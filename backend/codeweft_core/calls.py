"""Detect function calls as graph edges (COD-17)"""

import ast
from collections import Counter
from collections.abc import Iterator

from codeweft_core.models import Edge, Node

FuncNode = ast.FunctionDef | ast.AsyncFunctionDef
_NESTED_DEFS = (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)


def find_call_edges(nodes: dict[str, Node], scope_ids: dict[ast.AST, str]) -> list[Edge]:
    """Second pass: one call edge per (source, target) pair, with meta.count."""
    counts: Counter[tuple[str, str]] = Counter()

    for ast_node, source_id in scope_ids.items():
        if not isinstance(ast_node, FuncNode):
            continue
        for call in _calls_in(ast_node):
            target_id = _resolve(call.func, source_id, nodes)
            if target_id is not None:
                counts[(source_id, target_id)] += 1

    return [
        Edge(
            id=f"{source}->{target}:call",
            source=source,
            target=target,
            type="call",
            meta={"count": count},
        )
        for (source, target), count in counts.items()
    ]


def _calls_in(func: FuncNode) -> Iterator[ast.Call]:
    """Every call in the function body, in source order.

    Nested defs are skipped: they're nodes of their own and their calls are counted there.
    Calls inside a lambda count for the enclosing function (lambdas aren't nodes)."""
    stack: list[ast.AST] = list(reversed(func.body))
    while stack:
        node = stack.pop()
        if isinstance(node, _NESTED_DEFS):
            continue
        if isinstance(node, ast.Call):
            yield node
        stack.extend(reversed(list(ast.iter_child_nodes(node))))


def _resolve(func: ast.expr, source_id: str, nodes: dict[str, Node]) -> str | None:
    if isinstance(func, ast.Name):
        target_id = _lookup_name(func.id, source_id, nodes)
    elif (
        isinstance(func, ast.Attribute)
        and isinstance(func.value, ast.Name)
        and func.value.id == "self"
    ):
        target_id = _lookup_self(func.attr, source_id, nodes)
    else:
        return None  # obj.method(), x[0](), f()() need type inference: skipped for v1

    if target_id is None:
        return None  # builtins and anything we don't know about

    if nodes[target_id].type == "class":
        init_id = f"{target_id}.__init__"
        return init_id if init_id in nodes else target_id
    return target_id


def _lookup_name(name: str, source_id: str, nodes: dict[str, Node]) -> str | None:
    """Current scope, then enclosing scopes, then module level."""
    scope_id: str | None = source_id
    while scope_id is not None:
        scope = nodes[scope_id]
        candidate: str | None
        if scope.type in ("function", "method"):
            candidate = f"{scope_id}.<locals>.{name}"
        elif scope.type == "module":
            candidate = f"{scope_id}.{name}"
        else:
            candidate = None  # Python doesn't let methods see class-level names
        if candidate is not None and candidate in nodes:
            return candidate
        scope_id = scope.parent
    return None


def _lookup_self(attr: str, source_id: str, nodes: dict[str, Node]) -> str | None:
    """self.bar() inside a method -> module.ThisClass.bar"""
    method = nodes[source_id]
    if method.type != "method" or method.parent is None:
        return None
    candidate = f"{method.parent}.{attr}"
    return candidate if candidate in nodes else None
