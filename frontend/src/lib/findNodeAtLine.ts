import type { Graph, GraphNode } from "../types/graph";

// Innermost class, function or method containing the line (1-based), or null.
// The module node covers the whole file but isn't drawn, so it's skipped.
export function findNodeAtLine(graph: Graph, line: number): GraphNode | null {
  let innermost: GraphNode | null = null;
  for (const node of graph.nodes) {
    if (node.type === "module") continue;
    if (line < node.line_start || line > node.line_end) continue;
    if (!innermost || lineCount(node) <= lineCount(innermost)) innermost = node;
  }
  return innermost;
}

function lineCount(node: GraphNode): number {
  return node.line_end - node.line_start;
}
