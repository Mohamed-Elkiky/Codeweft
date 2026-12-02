"""POST /analyze: turn Python source code into graph JSON (COD-18)"""

import logging
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app.config import Settings, get_settings
from codeweft_core import Graph, parse

logger = logging.getLogger(__name__)

router = APIRouter(tags=["analyze"])


class AnalyzeRequest(BaseModel):
    code: str = Field(description="Python source code to analyse")
    filename: str = Field(default="main.py", min_length=1, description="Used for node ids")


@router.post(
    "/analyze",
    response_model=Graph,
    summary="Turn Python code into a graph",
    description=(
        "Parses the code and returns its functions, classes and methods as nodes, "
        "with 'contains' and 'call' edges. Code with a syntax error still returns 200, "
        "with 'errors' filled in and no nodes."
    ),
    responses={413: {"description": "Code is larger than MAX_CODE_BYTES"}},
)
def analyze(
    body: AnalyzeRequest,
    settings: Annotated[Settings, Depends(get_settings)],
) -> Graph:
    size = len(body.code.encode("utf-8"))
    if size > settings.max_code_bytes:
        raise HTTPException(
            status_code=413,
            detail=f"code is {size} bytes, the limit is {settings.max_code_bytes}",
        )

    try:
        return parse(body.code, body.filename)
    except Exception:
        logger.exception("unexpected error analysing %s", body.filename)
        raise HTTPException(status_code=500, detail="internal error analysing code") from None
