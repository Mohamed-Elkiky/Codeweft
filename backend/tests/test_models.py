import json
from pathlib import Path

import pytest
from pydantic import ValidationError

from codeweft_core.models import Graph

EXAMPLES_DIR = Path(__file__).resolve().parents[2] / "docs" / "examples"
EXAMPLE_FILES = sorted(EXAMPLES_DIR.glob("*.json"))


def test_examples_exist() -> None:
    assert EXAMPLE_FILES, f"no examples found in {EXAMPLES_DIR}"


@pytest.mark.parametrize("path", EXAMPLE_FILES, ids=lambda p: p.name)
def test_example_matches_models(path: Path) -> None:
    Graph.model_validate(json.loads(path.read_text(encoding="utf-8")))


def test_rejects_unknown_fields() -> None:
    with pytest.raises(ValidationError):
        Graph.model_validate({"version": "1", "nodes": [], "edges": [], "errors": [], "x": 1})


def test_rejects_edge_to_missing_node() -> None:
    edge = {"id": "a->b:call", "source": "a", "target": "b", "type": "call"}
    with pytest.raises(ValidationError):
        Graph.model_validate({"version": "1", "nodes": [], "edges": [edge], "errors": []})


def test_error_without_end_position_omits_it() -> None:
    error = {"message": "x", "line": 1, "column": 1}
    graph = Graph.model_validate({"version": "1", "nodes": [], "edges": [], "errors": [error]})

    assert graph.model_dump()["errors"][0] == {"message": "x", "line": 1, "column": 1}
