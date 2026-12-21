"""COD-26: one fixture per edge case in tests/fixtures/edge_cases/"""

import json
from pathlib import Path

import jsonschema
import pytest

from codeweft_core.models import Graph, Node
from codeweft_core.parser import parse

EDGE_CASES = Path(__file__).parent / "fixtures" / "edge_cases"
SCHEMA_PATH = Path(__file__).resolve().parents[2] / "docs" / "schema" / "graph.schema.json"


def parse_case(name: str) -> Graph:
    return parse((EDGE_CASES / f"{name}.py").read_text(encoding="utf-8"))


def ids(graph: Graph) -> dict[str, str]:
    """Node id -> type"""
    return {n.id: n.type for n in graph.nodes}


def calls(graph: Graph) -> set[str]:
    return {e.id for e in graph.edges if e.type == "call"}


def node(graph: Graph, node_id: str) -> Node:
    return next(n for n in graph.nodes if n.id == node_id)


def test_nested_functions() -> None:
    graph = parse_case("nested_functions")

    assert ids(graph) == {
        "main": "module",
        "main.outer": "function",
        "main.outer.<locals>.inner": "function",
        "main.outer.<locals>.helper": "function",
    }
    assert node(graph, "main.outer.<locals>.inner").parent == "main.outer"
    assert "main.outer->main.outer.<locals>.inner:contains" in {e.id for e in graph.edges}
    assert calls(graph) == {
        "main.outer->main.outer.<locals>.inner:call",
        "main.outer.<locals>.inner->main.outer.<locals>.helper:call",
    }


def test_decorators() -> None:
    graph = parse_case("decorators")

    for method in ("tax_rate", "create", "name"):
        assert ids(graph)[f"main.Shop.{method}"] == "method"
    assert node(graph, "main.Shop.tax_rate").meta["decorators"] == ["staticmethod"]
    assert node(graph, "main.Shop.create").meta["decorators"] == ["classmethod"]
    assert node(graph, "main.Shop.name").meta["decorators"] == ["property"]
    assert node(graph, "main.list_items").meta["decorators"] == ["app.get"]
    assert node(graph, "main.cached").meta["decorators"] == ["functools.lru_cache"]
    assert "decorators" not in node(graph, "main.Shop").meta


def test_lambdas_are_not_nodes() -> None:
    graph = parse_case("lambdas")

    assert ids(graph) == {"main": "module", "main.apply": "function"}
    assert calls(graph) == set()  # double() and sorted() don't resolve


def test_imports_recorded_on_module() -> None:
    graph = parse_case("imports")

    assert node(graph, "main").meta["imports"] == [
        {"module": "os", "name": None, "alias": None, "line": 1},
        {"module": "numpy", "name": None, "alias": "np", "line": 2},
        {"module": "pathlib", "name": "Path", "alias": None, "line": 3},
        {"module": "os.path", "name": "join", "alias": "path_join", "line": 4},
        {"module": ".", "name": "sibling", "alias": None, "line": 5},
        {"module": "..pkg", "name": "helpers", "alias": None, "line": 6},
        {"module": "json", "name": None, "alias": None, "line": 10},
    ]


def test_no_imports_means_no_imports_key() -> None:
    assert "imports" not in parse("def f():\n    pass\n").nodes[0].meta


def test_recursion_is_a_self_edge() -> None:
    graph = parse_case("recursion")

    assert calls(graph) == {"main.factorial->main.factorial:call"}


def test_nested_classes() -> None:
    graph = parse_case("nested_classes")

    assert ids(graph) == {
        "main": "module",
        "main.Outer": "class",
        "main.Outer.Inner": "class",
        "main.Outer.Inner.ping": "method",
        "main.Outer.Inner.pong": "method",
        "main.Outer.make": "method",
    }
    assert node(graph, "main.Outer.Inner").parent == "main.Outer"
    assert calls(graph) == {"main.Outer.Inner.ping->main.Outer.Inner.pong:call"}


def test_conditional_definitions() -> None:
    graph = parse_case("conditional_defs")

    assert ids(graph) == {
        "main": "module",
        "main.clear": "function",
        "main.fallback": "function",
        "main.setup": "function",
        "main.setup.<locals>.log": "function",
    }
    # Same name in both branches: the later one (else) wins
    assert node(graph, "main.clear").line_start == 10


def test_class_inside_function() -> None:
    graph = parse(
        "def build():\n"
        "    class Local:\n"
        "        def run(self):\n"
        "            return helper()\n"
        "    def helper():\n"
        "        return 1\n"
        "    return Local()\n"
    )

    assert ids(graph)["main.build.<locals>.Local"] == "class"
    assert ids(graph)["main.build.<locals>.Local.run"] == "method"
    assert calls(graph) == {
        "main.build->main.build.<locals>.Local:call",
        "main.build.<locals>.Local.run->main.build.<locals>.helper:call",
    }


def test_deeply_nested_function_body_does_not_raise() -> None:
    graph = parse("def f():\n    return " + "+".join(["1"] * 1000) + "\n")
    assert graph.nodes == []
    assert graph.errors[0].message == "code is too deeply nested to parse"


@pytest.mark.parametrize("path", sorted(EDGE_CASES.glob("*.py")), ids=lambda p: p.stem)
def test_edge_cases_validate_against_schema(path: Path) -> None:
    graph = parse(path.read_text(encoding="utf-8"))
    schema = json.loads(SCHEMA_PATH.read_text(encoding="utf-8"))

    assert graph.errors == []
    jsonschema.validate(graph.model_dump(mode="json"), schema)
    edge_ids = {e.id for e in graph.edges}
    for n in graph.nodes:
        if n.type != "module":
            assert f"{n.parent}->{n.id}:contains" in edge_ids
