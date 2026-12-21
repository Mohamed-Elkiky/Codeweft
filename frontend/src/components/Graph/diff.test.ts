import { describe, expect, it } from "vitest";
import type { Graph } from "../../types/graph";
import { changeRatio, diff, edgeId, needsFullLayout } from "./diff";

function node(id: string) {
  return {
    id,
    type: "function",
    name: id,
    file: "main.py",
    line_start: 1,
    line_end: 1,
    parent: null,
  };
}

function graph(ids: string[], edges: Graph["edges"] = []): Graph {
  return { version: "1", nodes: ids.map(node), edges, errors: [] } as Graph;
}

const ids = (items: { id: string }[]) => items.map((item) => item.id);

describe("diff", () => {
  it("splits nodes into added, removed and kept by id", () => {
    const d = diff(graph(["a", "b", "c"]), graph(["b", "c", "d"]));
    expect(ids(d.nodes.added)).toEqual(["d"]);
    expect(ids(d.nodes.removed)).toEqual(["a"]);
    expect(ids(d.nodes.kept)).toEqual(["b", "c"]);
  });

  it("treats a rename as one removed and one added", () => {
    const d = diff(graph(["main.foo"]), graph(["main.bar"]));
    expect(ids(d.nodes.removed)).toEqual(["main.foo"]);
    expect(ids(d.nodes.added)).toEqual(["main.bar"]);
    expect(d.nodes.kept).toEqual([]);
  });

  it("diffs edges by source, target and type", () => {
    const callAB = { source: "a", target: "b", type: "calls" };
    const callAC = { source: "a", target: "c", type: "calls" };
    const d = diff(
      graph(["a", "b", "c"], [callAB] as Graph["edges"]),
      graph(["a", "b", "c"], [callAB, callAC] as Graph["edges"]),
    );
    expect(d.edges.added.map(edgeId)).toEqual(["a->c:calls"]);
    expect(d.edges.kept.map(edgeId)).toEqual(["a->b:calls"]);
    expect(d.edges.removed).toEqual([]);
  });

  it("returns nothing changed for identical graphs", () => {
    const d = diff(graph(["a", "b"]), graph(["a", "b"]));
    expect(d.nodes.added).toEqual([]);
    expect(d.nodes.removed).toEqual([]);
    expect(ids(d.nodes.kept)).toEqual(["a", "b"]);
  });
});

describe("needsFullLayout", () => {
  it("is true on first load", () => {
    const prev = graph([]);
    const next = graph(["a"]);
    expect(needsFullLayout(prev, next, diff(prev, next))).toBe(true);
  });

  it("is false when adding one function to a big file", () => {
    const prev = graph(["a", "b", "c", "d", "e"]);
    const next = graph(["a", "b", "c", "d", "e", "f"]);
    expect(needsFullLayout(prev, next, diff(prev, next))).toBe(false);
  });

  it("is true when a totally new file is pasted", () => {
    const prev = graph(["a", "b", "c"]);
    const next = graph(["x", "y", "z"]);
    const d = diff(prev, next);
    expect(changeRatio(d, 3, 3)).toBe(2);
    expect(needsFullLayout(prev, next, d)).toBe(true);
  });
});
