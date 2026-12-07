import contextlib
import json
import threading
import time
from typing import Any

import pytest
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from app.api import ws
from codeweft_core import Graph, parse

CODE = "def a():\n    b()\n\n\ndef b():\n    pass\n"


def analyze(seq: int, code: str = CODE) -> dict[str, Any]:
    return {"type": "analyze", "seq": seq, "code": code}


def test_one_message_returns_graph_with_same_seq(client: TestClient) -> None:
    with client.websocket_connect("/ws/analyze") as socket:
        socket.send_json(analyze(1))
        reply = socket.receive_json()

    assert reply["type"] == "graph"
    assert reply["seq"] == 1
    Graph.model_validate(reply["graph"])
    assert {n["id"] for n in reply["graph"]["nodes"]} == {"main", "main.a", "main.b"}


def test_rapid_messages_only_reply_with_latest(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    # Hold the first parse until messages 2 and 3 have been received,
    # so the result for seq 1 is stale by the time it's ready
    first_parse_started = threading.Event()
    release_first_parse = threading.Event()

    def slow_parse(code: str, filename: str = "main.py") -> Graph:
        if not first_parse_started.is_set():
            first_parse_started.set()
            release_first_parse.wait(timeout=5)
        return parse(code, filename)

    monkeypatch.setattr(ws, "parse", slow_parse)

    with client.websocket_connect("/ws/analyze") as socket:
        socket.send_json(analyze(1))
        assert first_parse_started.wait(timeout=5)
        socket.send_json(analyze(2))
        socket.send_json(analyze(3))
        time.sleep(0.1)  # let the server read 2 and 3 before parse 1 finishes
        release_first_parse.set()

        reply = socket.receive_json()
        assert (reply["type"], reply["seq"]) == ("graph", 3)

        # Nothing for 1 or 2 is queued behind it: the next reply is for 4
        socket.send_json(analyze(4))
        assert socket.receive_json()["seq"] == 4


def test_invalid_json_returns_error_and_keeps_socket_open(client: TestClient) -> None:
    with client.websocket_connect("/ws/analyze") as socket:
        socket.send_text("{not json")
        error = socket.receive_json()

        socket.send_json(analyze(1))
        reply = socket.receive_json()

    assert error == {"type": "error", "message": "message is not valid JSON"}
    assert (reply["type"], reply["seq"]) == ("graph", 1)


@pytest.mark.parametrize(
    "message",
    [
        {"type": "analyze", "code": "x = 1"},
        {"type": "run", "seq": 1, "code": "x = 1"},
        {"type": "analyze", "seq": -1, "code": "x = 1"},
        ["not", "an", "object"],
    ],
)
def test_bad_message_shape_returns_error(client: TestClient, message: object) -> None:
    with client.websocket_connect("/ws/analyze") as socket:
        socket.send_text(json.dumps(message))
        reply = socket.receive_json()

    assert reply["type"] == "error"
    assert reply["message"].startswith("invalid message:")


def test_oversized_code_returns_error(client: TestClient) -> None:
    with client.websocket_connect("/ws/analyze") as socket:
        socket.send_json(analyze(7, "#" * 101_000))
        reply = socket.receive_json()

    assert reply["type"] == "error"
    assert reply["seq"] == 7
    assert "limit is 100000" in reply["message"]


def test_syntax_error_returns_graph_with_errors(client: TestClient) -> None:
    with client.websocket_connect("/ws/analyze") as socket:
        socket.send_json(analyze(1, "def broken(\n"))
        reply = socket.receive_json()

    assert reply["type"] == "graph"
    assert reply["graph"]["nodes"] == []
    assert len(reply["graph"]["errors"]) == 1


def test_connection_limit_per_ip(client: TestClient) -> None:
    with contextlib.ExitStack() as stack:
        for _ in range(5):
            stack.enter_context(client.websocket_connect("/ws/analyze"))

        with pytest.raises(WebSocketDisconnect) as exc_info:
            with client.websocket_connect("/ws/analyze"):
                pass
        assert exc_info.value.code == 1008

    # Slots are freed once the connections close
    with client.websocket_connect("/ws/analyze") as socket:
        socket.send_json(analyze(1))
        assert socket.receive_json()["seq"] == 1


def test_rejects_unknown_origin(client: TestClient) -> None:
    with pytest.raises(WebSocketDisconnect) as exc_info:
        with client.websocket_connect("/ws/analyze", headers={"Origin": "https://evil.example"}):
            pass
    assert exc_info.value.code == 1008


def test_allows_frontend_origin(client: TestClient) -> None:
    with client.websocket_connect(
        "/ws/analyze", headers={"Origin": "http://localhost:5173"}
    ) as socket:
        socket.send_json(analyze(1))
        assert socket.receive_json()["seq"] == 1
