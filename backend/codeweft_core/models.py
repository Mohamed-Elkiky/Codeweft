from typing import Any, Literal, Self

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    SerializerFunctionWrapHandler,
    model_serializer,
    model_validator,
)


class _StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Node(_StrictModel):
    id: str = Field(min_length=1)
    type: Literal["module", "class", "function", "method"]
    name: str = Field(min_length=1)
    file: str = Field(min_length=1)
    line_start: int = Field(ge=1)
    line_end: int = Field(ge=1)
    parent: str | None
    meta: dict[str, Any] = Field(default_factory=dict)

    @model_validator(mode="after")
    def _check_lines(self) -> Self:
        if self.line_end < self.line_start:
            raise ValueError(f"node {self.id}: line_end is before line_start")
        return self


class Edge(_StrictModel):
    id: str = Field(min_length=1)
    source: str = Field(min_length=1)
    target: str = Field(min_length=1)
    type: Literal["call", "contains"]
    meta: dict[str, Any] = Field(default_factory=dict)


class GraphError(_StrictModel):
    message: str
    line: int = Field(ge=1)
    column: int = Field(ge=1)
    end_line: int | None = Field(default=None, ge=1)
    end_column: int | None = Field(default=None, ge=1)

    @model_serializer(mode="wrap")
    def _drop_none(self, handler: SerializerFunctionWrapHandler) -> dict[str, Any]:
        data: dict[str, Any] = handler(self)
        return {key: value for key, value in data.items() if value is not None}


class Graph(_StrictModel):
    version: Literal["1"] = "1"
    nodes: list[Node] = Field(default_factory=list)
    edges: list[Edge] = Field(default_factory=list)
    errors: list[GraphError] = Field(default_factory=list)

    @model_validator(mode="after")
    def _check_invariants(self) -> Self:
        ids = [node.id for node in self.nodes]
        if len(ids) != len(set(ids)):
            raise ValueError("duplicate node ids")

        known = set(ids)
        for edge in self.edges:
            if edge.source not in known or edge.target not in known:
                raise ValueError(f"edge {edge.id} references an unknown node")

        if self.errors and (self.nodes or self.edges):
            raise ValueError("a graph with errors must have no nodes or edges")
        return self
