# Parser (`codeweft_core.parser`)

Turns Python source into a graph that matches [`schema.md`](schema.md).

## API

```python
from codeweft_core import parse

graph = parse(code, filename="main.py")  # -> Graph
```

`parse_with_scopes(code, filename)` returns a `ParseResult` with the `Graph`, the `ast.Module` and a map of AST node -> graph node id. Used internally by the call-edge pass; most callers want `parse()`.

## What it produces

| Source                     | Node type  | Id example            |
|----------------------------|------------|-----------------------|
| The file itself            | `module`   | `main`                |
| `class` at any level       | `class`    | `main.Shop`           |
| `def` directly in a class  | `method`   | `main.Shop.checkout`  |
| Any other `def`            | `function` | `main.greet`, `main.outer.<locals>.inner` |

- Every non-module node gets a `contains` edge from its parent.
- `async def` sets `meta.is_async: true`.
- `line_start` includes decorators; `meta.def_line` is the line of the `def` / `class` keyword.
- Line ranges are 1-based and inclusive.
- Paths are normalised: `\` becomes `/` and a leading `./` is dropped.
- Module id = path without `.py`, with `/` replaced by `.` (`utils/helpers.py` -> `utils.helpers`).
- Functions and classes defined inside a function get `<locals>` in their id, like Python's `__qualname__` (`main.outer.<locals>.inner`).
- Decorator names go in `meta.decorators` (arguments dropped: `@app.get("/")` -> `"app.get"`). `@staticmethod`, `@classmethod` and `@property` are still methods.
- Imports are recorded on the module node in `meta.imports` (resolved across files in COD-41).
- **Lambdas aren't nodes** (v1 decision): they're usually tiny and anonymous. Calls inside a lambda count for the function around it.

## Call edges (`codeweft_core.calls`)

A second pass walks every function and method body for calls and adds `call` edges.

| Call in source     | Resolves to                                                      |
|--------------------|------------------------------------------------------------------|
| `foo()`            | `foo` in the current function, enclosing functions, then module  |
| `self.bar()`       | `bar` on the method's own class                                  |
| `ClassName()`      | `ClassName.__init__` if defined, otherwise the class itself      |
| `obj.method()`     | Skipped (type unknown)                                           |
| `print()`, `len()` | Skipped (builtins don't resolve)                                 |

- One edge per source/target pair; `meta.count` = number of call sites.
- A function calling itself produces a self-edge.
- Calls at module level or directly in a class body aren't recorded.
- Calls that can't be resolved are dropped, never raised.

## Behaviour

- **Syntax errors:** returns a graph with no nodes or edges and one entry in `errors` (`message`, `line`, `column`, plus `end_line` / `end_column` when Python provides them). Never raises. `message` is Python's own wording without the file or line, and a trailing "(detected at line N)" is dropped when N is the error's own line. Python stops at the first error, so there's only ever one.
- **Code too deeply nested to parse:** same shape, with the message "code is too deeply nested to parse".
- **Redefined names:** the later definition wins, and the earlier node and its children are dropped (schema id rule 5).
- **Definitions inside `if` / `try` / `with` blocks** are found, at any level.

## Not handled yet

- Inherited methods (`self.x()` where `x` is on a parent class)
- Multiple files and cross-file calls (COD-41)

## Tests

- `backend/tests/test_parser.py`: nodes, ids, line ranges, errors, with sample inputs in `backend/tests/fixtures/`
- `backend/tests/test_calls.py`: call edges, using inline code snippets
- `backend/tests/test_parser_edge_cases.py`: COD-26 edge cases, one fixture per case in `backend/tests/fixtures/edge_cases/`

Fixtures are excluded from ruff and mypy because `syntax_error.py` is invalid on purpose.
