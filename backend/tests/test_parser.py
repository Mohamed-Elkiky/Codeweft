import json
import time
from pathlib import Path

import jsonschema
import pytest

from codeweft_core.models import Graph
from codeweft_core.parser import parse

FIXTURES = Path(__file__).parent / "fixtures"
SCHEMA_PATH = Path(__file__).resolve().parents[2] / "docs" / "schema" / "graph.schema.json"

NodeRow = tuple[str, str, int, int]


def parse_fixture(name: str) -> Graph:
    return parse((FIXTURES / name).read_text(encoding="utf-8"))


def node_rows(graph: Graph) -> list[NodeRow]:
    return [(n.id, n.type, n.line_start, n.line_end) for n in graph.nodes]


def contains_edges(graph: Graph) -> list[str]:
    return [e.id for e in graph.edges if e.type == "contains"]


def test_empty_file_has_module_nodes() -> None:
    graph = parse_fixture("empty.py")

    assert node_rows(graph) == [("main", "module", 1, 1)]
    assert graph.edges == []
    assert graph.errors == []


def test_two_top_level_functions() -> None:
    graph = parse_fixture("two_functions.py")

    assert node_rows(graph) == [
        ("main", "module", 1, 6),
        ("main.greet", "function", 1, 2),
        ("main.format_name", "function", 5, 6),
    ]
    assert contains_edges(graph) == ["main->main.greet:contains", "main->main.format_name:contains"]


def test_async_function_sets_is_async() -> None:
    graph = parse_fixture("async_function.py")

    assert node_rows(graph) == [
        ("main", "module", 1, 6),
        ("main.fetch", "function", 4, 6),
    ]
    assert graph.nodes[1].meta == {"is_async": True}


def test_syntax_error_return_one_error_and_no_nodes() -> None:
    graph = parse_fixture("syntax_error.py")

    assert graph.nodes == []
    assert graph.edges == []
    assert len(graph.errors) == 1
    assert graph.errors[0].line == 1
    assert "expected ':'" in graph.errors[0].message


def test_redifined_name_keeps_the_later_definition() -> None:
    graph = parse("def f():\n   pass\n\n\ndef f():\n    return 1\n")

    assert node_rows(graph) == [("main", "module", 1, 6), ("main.f", "function", 5, 6)]


@pytest.mark.parametrize("name", sorted(p.name for p in FIXTURES.glob("*.py")))
def test_output_validates_against_schema(name: str) -> None:
    schema = json.loads(SCHEMA_PATH.read_text(encoding="utf-8"))
    jsonschema.validate(parse_fixture(name).model_dump(mode="json"), schema)


def test_parses_1000_lines_under_50ms() -> None:
    code = "".join(f"def func_{i}(x):\n     return x + {i}\n\n" for i in range(334))
    assert code.count("\n") >= 1000

    timings: list[float] = []
    for _ in range(5):
        start = time.perf_counter()
        parse(code)
        timings.append(time.perf_counter() - start)

    assert min(timings) < 0.05
