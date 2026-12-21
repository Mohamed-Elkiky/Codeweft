import { describe, expect, it } from "vitest";
import { layout, positionsOf, stableLayout } from "./layout";
import type { FlowEdge, FlowNode } from "./toFlow";

const fn = (id: string) =>
  ({
    id,
    type: "function",
    position: { x: 0, y: 0 },
    data: {},
  }) as unknown as FlowNode;

const call = (source: string, target: string) =>
  ({ id: `${source}->${target}`, source, target }) as unknown as FlowEdge;

const at = (nodes: FlowNode[], id: string) => {
  const node = nodes.find((n) => n.id === id);
  if (!node) throw new Error(`no node ${id}`);
  return node;
};

const overlap = (a: FlowNode, b: FlowNode) =>
  a.position.x < b.position.x + (b.width ?? 0) &&
  b.position.x < a.position.x + (a.width ?? 0) &&
  a.position.y < b.position.y + (b.height ?? 0) &&
  b.position.y < a.position.y + (a.height ?? 0);

describe("stableLayout", () => {
  const before = layout([fn("a"), fn("b")], [call("a", "b")]);
  const remembered = positionsOf(before);
  const kept = new Set(["a", "b"]);

  it("doesn't move existing nodes when one is added", () => {
    const after = stableLayout(
      [fn("a"), fn("b"), fn("c")],
      [call("a", "b"), call("a", "c")],
      remembered,
      kept,
    );
    expect(at(after, "a").position).toEqual(remembered.get("a"));
    expect(at(after, "b").position).toEqual(remembered.get("b"));
  });

  it("places a new node without overlapping anything", () => {
    const after = stableLayout(
      [fn("a"), fn("b"), fn("c")],
      [call("a", "b"), call("a", "c")],
      remembered,
      kept,
    );
    expect(overlap(at(after, "c"), at(after, "a"))).toBe(false);
    expect(overlap(at(after, "c"), at(after, "b"))).toBe(false);
  });

  it("puts a new node with no neighbours below everything", () => {
    const after = stableLayout(
      [fn("a"), fn("b"), fn("c")],
      [call("a", "b")],
      remembered,
      kept,
    );
    const bottom = Math.max(
      ...["a", "b"].map(
        (id) => at(after, id).position.y + (at(after, id).height ?? 0),
      ),
    );
    expect(at(after, "c").position.y).toBeGreaterThan(bottom);
  });

  it("puts a returning node back where it was", () => {
    const withOld = new Map([...remembered, ["c", { x: 1000, y: 1000 }]]);
    const after = stableLayout(
      [fn("a"), fn("b"), fn("c")],
      [call("a", "b")],
      withOld,
      kept,
    );
    expect(at(after, "c").position).toEqual({ x: 1000, y: 1000 });
  });
});
