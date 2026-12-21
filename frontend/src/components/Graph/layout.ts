import dagre from "@dagrejs/dagre";
import type { XYPosition } from "@xyflow/react";

import type { FlowEdge, FlowNode } from "./toFlow";

export const NODE_WIDTH = 180;
export const NODE_HEIGHT = 40;
export const CLASS_HEADER = 32;
const CLASS_PADDING = 12;
const METHOD_GAP = 8;

interface Size {
  width: number;
  height: number;
}

// Positions nodes left-to-right with dagre. Methods are stacked inside their class,
// and dagre lays out the top level (classes count as one box each).
export function layout(nodes: FlowNode[], edges: FlowEdge[]): FlowNode[] {
  const children = new Map<string, FlowNode[]>();
  const parentOf = new Map<string, string>();
  for (const node of nodes) {
    if (!node.parentId) continue;
    parentOf.set(node.id, node.parentId);
    const siblings = children.get(node.parentId) ?? [];
    siblings.push(node);
    children.set(node.parentId, siblings);
  }

  const topLevel = nodes.filter((node) => !node.parentId);

  const sizeOf = (node: FlowNode): Size => {
    if (node.type !== "class")
      return { width: NODE_WIDTH, height: NODE_HEIGHT };
    const count = children.get(node.id)?.length ?? 0;
    const methodHeight =
      count * NODE_HEIGHT + Math.max(0, count - 1) * METHOD_GAP;
    return {
      width: NODE_WIDTH + 2 * CLASS_PADDING,
      height: CLASS_HEADER + methodHeight + CLASS_PADDING,
    };
  };

  const g = new dagre.graphlib.Graph();
  g.setGraph({
    rankdir: "LR",
    nodesep: 40,
    ranksep: 80,
    marginx: 20,
    marginy: 20,
  });
  g.setDefaultEdgeLabel(() => ({}));

  for (const node of topLevel) {
    g.setNode(node.id, sizeOf(node));
  }

  // A call to/from a method counts as a call to/from its class for layout purposes
  const boxOf = (id: string) => parentOf.get(id) ?? id;
  for (const edge of edges) {
    const source = boxOf(edge.source);
    const target = boxOf(edge.target);
    if (source !== target) g.setEdge(source, target);
  }

  dagre.layout(g);

  // Parents must come before their children for React Flow
  const result: FlowNode[] = [];
  for (const node of topLevel) {
    const { width, height } = sizeOf(node);
    const centre = g.node(node.id);
    // dagre gives the centre; React Flow wants the top-left corner
    result.push({
      ...node,
      position: {
        x: (centre.x ?? 0) - width / 2,
        y: (centre.y ?? 0) - height / 2,
      },
      width,
      height,
    });

    (children.get(node.id) ?? []).forEach((child, index) => {
      result.push({
        ...child,
        position: {
          x: CLASS_PADDING,
          y: CLASS_HEADER + index * (NODE_HEIGHT + METHOD_GAP),
        },
        width: NODE_WIDTH,
        height: NODE_HEIGHT,
      });
    });
  }

  return result;
}

const PLACE_GAP = 40;

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

const rectOf = (position: XYPosition, node: FlowNode): Rect => ({
  x: position.x,
  y: position.y,
  width: node.width ?? NODE_WIDTH,
  height: node.height ?? NODE_HEIGHT,
});

const overlaps = (a: Rect, b: Rect) =>
  a.x < b.x + b.width + PLACE_GAP &&
  b.x < a.x + a.width + PLACE_GAP &&
  a.y < b.y + b.height + PLACE_GAP &&
  b.y < a.y + a.height + PLACE_GAP;

// Top-level positions only: methods are placed relative to their class
export function positionsOf(nodes: FlowNode[]): Map<string, XYPosition> {
  return new Map(
    nodes
      .filter((node) => !node.parentId)
      .map((node) => [node.id, node.position]),
  );
}

// Like layout(), but kept boxes stay where they were. A returning box gets its old spot,
// a new box goes next to a neighbour (offset like dagre would), or under everything.
// Then new boxes are nudged down until they don't overlap anything.
export function stableLayout(
  nodes: FlowNode[],
  edges: FlowEdge[],
  remembered: Map<string, XYPosition>,
  keptIds: Set<string>,
): FlowNode[] {
  const fresh = layout(nodes, edges);
  const freshById = new Map(fresh.map((node) => [node.id, node]));

  const parentOf = new Map<string, string>();
  for (const node of nodes) {
    if (node.parentId) parentOf.set(node.id, node.parentId);
  }
  const boxOf = (id: string) => parentOf.get(id) ?? id;

  const neighbours = new Map<string, string[]>();
  const link = (from: string, to: string) =>
    neighbours.set(from, [...(neighbours.get(from) ?? []), to]);
  for (const edge of edges) {
    const source = boxOf(edge.source);
    const target = boxOf(edge.target);
    if (source === target) continue;
    link(source, target);
    link(target, source);
  }

  const topLevel = fresh.filter((node) => !node.parentId);
  const positions = new Map<string, XYPosition>();
  const placed: Rect[] = [];

  const nearNeighbour = (node: FlowNode): XYPosition | undefined => {
    for (const id of neighbours.get(node.id) ?? []) {
      const anchorAt = positions.get(id);
      const anchorFresh = freshById.get(id);
      if (!anchorAt || !anchorFresh) continue;
      return {
        x: anchorAt.x + node.position.x - anchorFresh.position.x,
        y: anchorAt.y + node.position.y - anchorFresh.position.y,
      };
    }
    return undefined;
  };

  const belowAll = (node: FlowNode): XYPosition => {
    if (placed.length === 0) return node.position;
    return {
      x: Math.min(...placed.map((rect) => rect.x)),
      y: Math.max(...placed.map((rect) => rect.y + rect.height)) + PLACE_GAP,
    };
  };

  // Kept boxes stay exactly where they were
  for (const node of topLevel) {
    const old = remembered.get(node.id);
    if (!old || !keptIds.has(node.id)) continue;
    positions.set(node.id, old);
    placed.push(rectOf(old, node));
  }

  for (const node of topLevel) {
    if (positions.has(node.id)) continue;
    let target =
      remembered.get(node.id) ?? nearNeighbour(node) ?? belowAll(node);
    let hit = placed.find((rect) => overlaps(rectOf(target, node), rect));
    while (hit) {
      target = { x: target.x, y: hit.y + hit.height + PLACE_GAP };
      hit = placed.find((rect) => overlaps(rectOf(target, node), rect));
    }
    positions.set(node.id, target);
    placed.push(rectOf(target, node));
  }

  return fresh.map((node) => {
    const position = positions.get(node.id);
    return position ? { ...node, position } : node;
  });
}
