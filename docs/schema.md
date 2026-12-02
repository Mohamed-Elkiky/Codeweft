# Codeweft Graph Schema (v1)

Contract between `backend/codeweft_core` and `frontend/src/components/Graph`. Breaking changes need both devs' approval and a version bump.

JSON Schema: [`schema/graph.schema.json`](schema/graph.schema.json)

## Top level

| Field     | Type           | Required |
|-----------|----------------|----------|
| `version` | `"1"`          | yes      |
| `nodes`   | array of Node  | yes      |
| `edges`   | array of Edge  | yes      |
| `errors`  | array of Error | yes      |

## Node

| Field        | Type           | Required | Notes                                         |
|--------------|----------------|----------|-----------------------------------------------|
| `id`         | string         | yes      | See Id rules                                  |
| `type`       | enum           | yes      | `module` \| `class` \| `function` \| `method` |
| `name`       | string         | yes      | Display name                                  |
| `file`       | string         | yes      | Path relative to project root                 |
| `line_start` | integer >= 1   | yes      | 1-based, inclusive, includes decorators       |
| `line_end`   | integer >= 1   | yes      | 1-based, inclusive                            |
| `parent`     | string \| null | yes      | `null` only for modules                       |
| `meta`       | object         | no       | Defaults to `{}`                              |

`method` = `def` directly inside a class. `function` = any other `def`.

`meta.def_line` = line of the `def`/`class` keyword (classes, functions, methods).

## Edge

| Field    | Type   | Required | Notes                         |
|----------|--------|----------|-------------------------------|
| `id`     | string | yes      | `{source}->{target}:{type}`   |
| `source` | string | yes      | Node id                       |
| `target` | string | yes      | Node id                       |
| `type`   | enum   | yes      | `call` \| `contains`          |
| `meta`   | object | no       | `count` = number of call sites|

## Error

| Field        | Type         | Required |
|--------------|--------------|----------|
| `message`    | string       | yes      |
| `line`       | integer >= 1 | yes      |
| `column`     | integer >= 1 | yes      |
| `end_line`   | integer >= 1 | no       |
| `end_column` | integer >= 1 | no       |

`end_column` is exclusive (points one past the last character).

## Id rules

Built from names, never line numbers. Matches Python's `__qualname__`.

1. Module: file path without `.py`, `/` replaced by `.`
2. Class, function, method: `{parent}.{name}`
3. Defined inside a function body: `{function}.<locals>.{name}`
4. Nested class: `{outer}.{name}`
5. Same name defined twice in one scope: later one wins

## Invariants

- Node ids are unique
- Every edge `source` and `target` exists in `nodes`
- Every non-module node has an existing `parent` and a matching `contains` edge
- If `errors` is non-empty, `nodes` and `edges` are empty
- `line_end >= line_start`

## Versioning

- New optional field: no bump
- Rename, remove or change meaning: bump `version`