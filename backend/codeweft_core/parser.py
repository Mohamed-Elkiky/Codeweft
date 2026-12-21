"""Turn Python source code into graph nodes (COD-16, edge cases in COD-26)"""

import ast
import re
from dataclasses import dataclass, field
from typing import Any, Literal

from codeweft_core.calls import find_call_edges
from codeweft_core.models import Edge, Graph, GraphError, Node

NodeKind = Literal["class", "function", "method"]
DefNode = ast.ClassDef | ast.FunctionDef | ast.AsyncFunctionDef


@dataclass
class ParseResult:
    """Graph plus the parser's internals, so COD-17 can reuse them"""

    graph: Graph
    tree: ast.Module | None = None
    scope_ids: dict[ast.AST, str] = field(default_factory=dict)


def parse(code: str, filename: str = "main.py") -> Graph:
    return parse_with_scopes(code, filename).graph


def parse_with_scopes(code: str, filename: str = "main.py") -> ParseResult:
    collector = _NodeCollector(filename)
    try:
        tree = ast.parse(code, filename=filename)
        collector.collect(tree, code)
    except SyntaxError as exc:
        return ParseResult(graph=Graph(errors=[_syntax_error(exc)]))
    except (MemoryError, RecursionError):
        error = GraphError(message="code is too deeply nested to parse", line=1, column=1)
        return ParseResult(graph=Graph(errors=[error]))

    call_edges = find_call_edges(collector.nodes, collector.scope_ids)
    graph = Graph(
        nodes=list(collector.nodes.values()),
        edges=[*collector.edges.values(), *call_edges],
    )
    return ParseResult(graph=graph, tree=tree, scope_ids=collector.scope_ids)


def _syntax_error(exc: SyntaxError) -> GraphError:
    line = max(exc.lineno or 1, 1)
    column = max(exc.offset or 1, 1)
    end_line = exc.end_lineno if exc.end_lineno and exc.end_lineno >= line else None
    end_column = exc.end_offset if end_line and exc.end_offset and exc.end_offset >= 1 else None
    return GraphError(
        message=_clean_message(exc.msg, line),
        line=line,
        column=column,
        end_line=end_line,
        end_column=end_column,
    )


# "unterminated string literal (detected at line 3)": drop the suffix when it's the error's own line
_DETECTED_AT = re.compile(r" \(detected at line (\d+)\)$")


def _clean_message(msg: str | None, line: int) -> str:
    """Python's message without the noise, e.g. no "(detected at line N)" repeating the line"""
    message = (msg or "invalid syntax").strip()
    match = _DETECTED_AT.search(message)
    if match and int(match.group(1)) == line:
        message = message[: match.start()]
    return message or "invalid syntax"


def normalise_path(filename: str) -> str:
    path = filename.replace("\\", "/")
    while path.startswith("./"):
        path = path[2:]
    return path


def module_id_for(filename: str) -> str:
    path = normalise_path(filename)
    if path.endswith(".py"):
        path = path[:-3]
    return path.replace("/", ".")


class _NodeCollector(ast.NodeVisitor):
    def __init__(self, filename: str) -> None:
        self.filename = normalise_path(filename)
        self.nodes: dict[str, Node] = {}
        self.edges: dict[str, Edge] = {}
        self.scope_ids: dict[ast.AST, str] = {}
        self._stack: list[Node] = []
        self._imports: list[dict[str, Any]] = []

    def collect(self, tree: ast.Module, code: str) -> None:
        module_id = module_id_for(self.filename)
        module = Node(
            id=module_id,
            type="module",
            name=module_id.rsplit(".", 1)[-1],
            file=self.filename,
            line_start=1,
            line_end=max(len(code.splitlines()), 1),
            parent=None,
        )
        self.nodes[module_id] = module
        self.scope_ids[tree] = module_id
        self._stack.append(module)
        self.generic_visit(tree)
        self._stack.pop()
        if self._imports:
            module.meta["imports"] = self._imports

    def visit_Import(self, node: ast.Import) -> None:
        for alias in node.names:
            self._record_import(alias.name, None, alias.asname, node.lineno)

    def visit_ImportFrom(self, node: ast.ImportFrom) -> None:
        # Relative imports keep their dots: `from ..pkg import x` -> module "..pkg"
        module = "." * node.level + (node.module or "")
        for alias in node.names:
            self._record_import(module, alias.name, alias.asname, node.lineno)

    def _record_import(self, module: str, name: str | None, alias: str | None, line: int) -> None:
        self._imports.append({"module": module, "name": name, "alias": alias, "line": line})

    def visit_ClassDef(self, node: ast.ClassDef) -> None:
        class_node = self._add(node, "class", meta={})
        self._stack.append(class_node)
        self.generic_visit(node)
        self._stack.pop()

    def visit_FunctionDef(self, node: ast.FunctionDef) -> None:
        self._visit_function(node, is_async=False)

    def visit_AsyncFunctionDef(self, node: ast.AsyncFunctionDef) -> None:
        self._visit_function(node, is_async=True)

    def _visit_function(
        self, node: ast.FunctionDef | ast.AsyncFunctionDef, *, is_async: bool
    ) -> None:
        kind: NodeKind = "method" if self._stack[-1].type == "class" else "function"
        function_node = self._add(node, kind, meta={"is_async": is_async})
        # Descend so nested functions and classes become nodes too
        self._stack.append(function_node)
        self.generic_visit(node)
        self._stack.pop()

    def _add(self, node: DefNode, kind: NodeKind, meta: dict[str, Any]) -> Node:
        parent = self._stack[-1]
        # Matches __qualname__: things defined inside a function get `<locals>`
        if parent.type in ("function", "method"):
            node_id = f"{parent.id}.<locals>.{node.name}"
        else:
            node_id = f"{parent.id}.{node.name}"
        self._remove(node_id)  # docs/schema.md id rule 5: Later definition wins

        line_start = min([d.lineno for d in node.decorator_list] + [node.lineno])
        decorators = [_decorator_name(d) for d in node.decorator_list]
        if decorators:
            meta = {**meta, "decorators": decorators}
        graph_node = Node(
            id=node_id,
            type=kind,
            name=node.name,
            file=self.filename,
            line_start=line_start,
            line_end=node.end_lineno or node.lineno,
            parent=parent.id,
            meta={**meta, "def_line": node.lineno},
        )
        self.nodes[node_id] = graph_node
        self.scope_ids[node] = node_id

        edge_id = f"{parent.id}->{node_id}:contains"
        self.edges[edge_id] = Edge(id=edge_id, source=parent.id, target=node_id, type="contains")
        return graph_node

    def _remove(self, node_id: str) -> None:
        prefix = f"{node_id}."
        doomed = {i for i in self.nodes if i == node_id or i.startswith(prefix)}
        if not doomed:
            return
        for i in doomed:
            del self.nodes[i]
        self.edges = {
            k: e for k, e in self.edges.items() if e.source not in doomed and e.target not in doomed
        }
        self.scope_ids = {k: v for k, v in self.scope_ids.items() if v not in doomed}


def _decorator_name(expr: ast.expr) -> str:
    """`@staticmethod` -> "staticmethod", `@app.get("/")` -> "app.get" (arguments dropped)"""
    if isinstance(expr, ast.Call):
        expr = expr.func
    return ast.unparse(expr)
