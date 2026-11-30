# Codeweft Graph Schema (v1)

The graph JSON is the contract between the parser (`backend/codeweft_core`) and the UI (`frontend/src/components/Graph`).
Both sides must match this document. Any change needs a PR approved by both devs and a version bump if it breaks existing payloads.

JSON Schema: [`schema/graph.schema.json`](schema/graph.schema.json)
Examples: [`examples/`](examples/)

---

## Top level

| Field     | Type            | Required | Notes                                         |
|-----------|-----------------|----------|-----------------------------------------------|
| `version` | string          | yes      | Always `"1"` for this schema                  |
| `nodes`   | array of Node   | yes      | Empty when the code has a syntax error        |
| `edges`   | array of Edge   | yes      | Empty when the code has a syntax error        |
| `errors`  | array of Error  | yes      | Empty when the code parses                    |

## Node

| Field        | Type           | Required | Notes                                                       |
|--------------|----------------|----------|-------------------------------------------------------------|
| `id`         | string         | yes      | Stable dotted path, see **Id rules**                        |
| `type`       | enum           | yes      | `module` \| `class` \| `function` \| `method`               |
| `name`       | string         | yes      | Short display name, e.g. `checkout`                         |
| `file`       | string         | yes      | File path relative to the project root, e.g. `main.py`      |
| `line_start` | integer (>= 1) | yes      | 1-based, inclusive                                          |
| `line_end`   | integer (>= 1) | yes      | 1-based, inclusive, `>= line_start`                         |
| `parent`     | string \| null | yes      | Id of the containing node, `null` only for modules          |
| `meta`       | object         | no       | Extras, e.g. `is_async`, `decorators`. Defaults to `{}`     |

**`type` rules**
- `method`: a `def` directly inside a `class` body
- `function`: any other `def`, including nested functions
- `class`: a `class` statement
- `module`: one per file

## Edge

| Field    | Type   | Required | Notes                                      |
|----------|--------|----------|--------------------------------------------|
| `id`     | string | yes      | `"{source}->{target}:{type}"`              |
| `source` | string | yes      | Node id                                    |
| `target` | string | yes      | Node id                                    |
| `type`   | enum   | yes      | `call` \| `contains`                       |
| `meta`   | object | no       | Extras, e.g. `count` (number of call sites)|

- `contains`: parent to child (module to class, class to method, function to nested function)
- `call`: caller to callee. One edge per pair; repeated calls go in `meta.count`
- Recursion is a `call` edge where `source == target`

## Error

| Field        | Type           | Required | Notes                    |
|--------------|----------------|----------|--------------------------|
| `message`    | string         | yes      | Python's error message   |
| `line`       | integer (>= 1) | yes      | 1-based                  |
| `column`     | integer (>= 1) | yes      | 1-based                  |
| `end_line`   | integer (>= 1) | no       | Used for editor squiggles|
| `end_column` | integer (>= 1) | no       | Used for editor squiggles|

---

## Id rules

Ids