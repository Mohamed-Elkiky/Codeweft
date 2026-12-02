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


def test_empty_file_has_module_node() -> None:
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
    assert graph.nodes[1].meta == {"is_async": True, "def_line": 4}


def test_syntax_error_returns_one_error_and_no_nodes() -> None:
    graph = parse_fixture("syntax_error.py")

    assert graph.nodes == []
    assert graph.edges == []
    assert len(graph.errors) == 1
    assert graph.errors[0].line == 1
    assert "expected ':'" in graph.errors[0].message


def test_redefined_name_keeps_the_later_definition() -> None:
    graph = parse("def f():\n    pass\n\n\ndef f():\n    return 1\n")

    assert node_rows(graph) == [("main", "module", 1, 6), ("main.f", "function", 5, 6)]


@pytest.mark.parametrize("name", sorted(p.name for p in FIXTURES.glob("*.py")))
def test_output_validates_against_schema(name: str) -> None:
    schema = json.loads(SCHEMA_PATH.read_text(encoding="utf-8"))
    jsonschema.validate(parse_fixture(name).model_dump(mode="json"), schema)


def test_parses_1000_lines_under_50ms() -> None:
    code = "".join(f"def func_{i}(x):\n    return x + {i}\n\n" for i in range(334))
    assert code.count("\n") >= 1000

    timings: list[float] = []
    for _ in range(5):
        start = time.perf_counter()
        parse(code)
        timings.append(time.perf_counter() - start)

    assert min(timings) < 0.05


def test_syntax_error_has_end_position() -> None:
    error = parse_fixture("syntax_error.py").errors[0]

    assert (error.line, error.column, error.end_line, error.end_column) == (1, 16, 1, 17)


def test_pathological_input_returns_error_not_crash() -> None:
    graph = parse("x = " + "-" * 100_000 + "1")

    assert graph.nodes == []
    assert len(graph.errors) == 1


def test_windows_path_is_normalised() -> None:
    graph = parse("def f(): pass", filename="pkg\\mod.py")

    assert [(n.id, n.file) for n in graph.nodes] == [
        ("pkg.mod", "pkg/mod.py"),
        ("pkg.mod.f", "pkg/mod.py"),
    ]


def test_decorated_function_starts_at_decorator() -> None:
    graph = parse("@app.get('/users')\n@auth\ndef list_users():\n    return []\n")

    assert node_rows(graph)[1] == ("main.list_users", "function", 1, 4)
    assert graph.nodes[1].meta["def_line"] == 3


@pytest.mark.parametrize("name", sorted(p.name for p in FIXTURES.glob("*.py")))
def test_every_child_has_contains_edge(name: str) -> None:
    graph = parse_fixture(name)
    edge_ids = {e.id for e in graph.edges}

    for node in graph.nodes:
        if node.type != "module":
            assert f"{node.parent}->{node.id}:contains" in edge_ids


def test_class_with_init_and_two_methods() -> None:
    graph = parse_fixture("class_methods.py")

    assert node_rows(graph) == [
        ("main", "module", 1, 9),
        ("main.Shop", "class", 1, 9),
        ("main.Shop.__init__", "method", 2, 3),
        ("main.Shop.add", "method", 5, 6),
        ("main.Shop.total", "method", 8, 9),
    ]
    assert contains_edges(graph) == [
        "main->main.Shop:contains",
        "main.Shop->main.Shop.__init__:contains",
        "main.Shop->main.Shop.add:contains",
        "main.Shop->main.Shop.total:contains",
    ]
