"""WebSocket /ws/analyze: live analysis while typing (COD-21)

Protocol is documented in docs/schema.md. One parse runs at a time per connection;
while it runs, newer messages replace the pending one, and a result is only sent if
no newer message arrived while it was being parsed.
"""

import asyncio
import contextlib
import json
import logging
from collections import Counter
from typing import Any, Literal

from fastapi import APIRouter, WebSocket, status
from pydantic import BaseModel, Field, ValidationError
from starlette.websockets import WebSocketDisconnect, WebSocketState

from app.config import get_settings
from codeweft_core import parse

logger = logging.getLogger(__name__)

router = APIRouter(tags=["analyze"])

# Open connections per client IP. Single process for now; needs Redis or similar
# if the backend ever runs more than one worker (COD-48).
_open_connections: Counter[str] = Counter()


class AnalyzeMessage(BaseModel):
    type: Literal["analyze"]
    seq: int = Field(ge=0)
    code: str
    filename: str = Field(default="main.py", min_length=1)


class _Session:
    def __init__(self, websocket: WebSocket, max_code_bytes: int) -> None:
        self.websocket = websocket
        self.max_code_bytes = max_code_bytes
        self.pending: AnalyzeMessage | None = None
        self.latest_seq = -1
        self.wake = asyncio.Event()
        self.send_lock = asyncio.Lock()

    async def run(self) -> None:
        worker = asyncio.create_task(self._work())
        try:
            await self._receive()
        finally:
            worker.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await worker

    async def _receive(self) -> None:
        while True:
            frame = await self.websocket.receive()
            if frame["type"] == "websocket.disconnect":
                return

            text = frame.get("text")
            if text is None:
                await self._send_error("expected a text frame with JSON")
                continue

            message = await self._validate(text)
            if message is None:
                continue

            # Anything still being parsed is now out of date
            self.latest_seq = message.seq

            size = len(message.code.encode("utf-8"))
            if size > self.max_code_bytes:
                self.pending = None
                await self._send_error(
                    f"code is {size} bytes, the limit is {self.max_code_bytes}",
                    seq=message.seq,
                )
                continue

            self.pending = message
            self.wake.set()

    async def _validate(self, text: str) -> AnalyzeMessage | None:
        try:
            data = json.loads(text)
        except json.JSONDecodeError:
            await self._send_error("message is not valid JSON")
            return None
        try:
            return AnalyzeMessage.model_validate(data)
        except ValidationError as exc:
            first = exc.errors()[0]
            field = ".".join(str(part) for part in first["loc"]) or "message"
            await self._send_error(f"invalid message: {field}: {first['msg']}")
            return None

    async def _work(self) -> None:
        while True:
            await self.wake.wait()
            self.wake.clear()
            message, self.pending = self.pending, None
            if message is None:
                continue

            try:
                graph = await asyncio.to_thread(parse, message.code, message.filename)
            except Exception:
                logger.exception("unexpected error analysing %s", message.filename)
                await self._send_error("internal error analysing code", seq=message.seq)
                continue

            if message.seq != self.latest_seq:
                continue  # newer code arrived while parsing; never send a stale graph

            await self._send(
                {"type": "graph", "seq": message.seq, "graph": graph.model_dump(mode="json")}
            )

    async def _send_error(self, text: str, seq: int | None = None) -> None:
        payload: dict[str, Any] = {"type": "error", "message": text}
        if seq is not None:
            payload["seq"] = seq
        await self._send(payload)

    async def _send(self, payload: dict[str, Any]) -> None:
        async with self.send_lock:
            if self.websocket.application_state != WebSocketState.CONNECTED:
                return
            # Client went away mid-send; the receive loop will see the disconnect
            with contextlib.suppress(WebSocketDisconnect, RuntimeError):
                await self.websocket.send_json(payload)


@router.websocket("/ws/analyze")
async def analyze_ws(websocket: WebSocket) -> None:
    settings = get_settings()

    # CORS middleware doesn't cover WebSockets. Browsers always send Origin;
    # non-browser clients (tests, CLI) don't, so a missing Origin is allowed.
    origin = websocket.headers.get("origin")
    if origin is not None and origin not in settings.cors_origin_list:
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        return

    ip = websocket.client.host if websocket.client else "unknown"
    if _open_connections[ip] >= settings.max_ws_connections_per_ip:
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        return

    _open_connections[ip] += 1
    try:
        await websocket.accept()
        await _Session(websocket, settings.max_code_bytes).run()
    finally:
        _open_connections[ip] -= 1
        if _open_connections[ip] <= 0:
            del _open_connections[ip]
