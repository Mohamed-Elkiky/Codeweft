import { describe, expect, it } from "vitest";

import type { Graph, GraphNode, NodeType } from "../types/graph";
import { findNodeAtLine } from "./findNodeAtLine";

function node(
  id: string,
  type: NodeType,
  line_start: number,
  line_end: number,
): GraphNode {
  return {
    id,
    type,
    name: id,
    file: "main.py",
    line_start,
    line_end,
    parent: null,
  };
}

const graph: Graph = {
  version: "1",
  nodes: [
    node("main", "module", 1, 20),
    node("main.Cart", "class", 1, 10),
    node("main.Cart.add", "method", 3, 5),
    node("main.Cart.total", "method", 7, 10),
    node("main.run", "function", 13, 15),
  ],
  edges: [],
  errors: [],
};

const idAt = (line: number) => findNodeAtLine(graph, line)?.id ?? null;

describe("findNodeAtLine", () => {
  it("picks the method, not the class around it", () => {
    expect(idAt(4)).toBe("main.Cart.add");
  });

  it("includes the first and last line of a node", () => {
    expect(idAt(7)).toBe("main.Cart.total");
    expect(idAt(10)).toBe("main.Cart.total");
  });

  it("falls back to the class between methods", () => {
    expect(idAt(6)).toBe("main.Cart");
  });

  it("finds top-level functions", () => {
    expect(idAt(14)).toBe("main.run");
  });

  it("returns null outside any class or function, even though the module covers it", () => {
    expect(idAt(12)).toBeNull();
    expect(idAt(99)).toBeNull();
  });
});
