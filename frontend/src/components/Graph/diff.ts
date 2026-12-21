import type { Graph } from "../../types/graph";

type GraphNode = Graph["nodes"][number];
type GraphEdge = Graph["edges"][number];

export interface DiffResult<T> {
  added: T[];
  removed: T[];
  kept: T[];
}

export interface GraphDiff {
  nodes: DiffResult<GraphNode>;
  edges: DiffResult<GraphEdge>;
}

// Above this share of changed nodes, do a full re-layout (e.g. pasted a new file)
export const RELAYOUT_THRESHOLD = 0.4;

export function edgeId(edge: GraphEdge): string {
  return `${edge.source}->${edge.target}:${edge.type}`;
}

function diffBy<T>(
  prev: T[],
  next: T[],
  key: (item: T) => string,
): DiffResult<T> {
  const prevKeys = new Set(prev.map(key));
  const nextKeys = new Set(next.map(key));
  return {
    added: next.filter((item) => !prevKeys.has(key(item))),
    removed: prev.filter((item) => !nextKeys.has(key(item))),
    kept: next.filter((item) => prevKeys.has(key(item))),
  };
}

export function diff(prev: Graph, next: Graph): GraphDiff {
  return {
    nodes: diffBy(prev.nodes, next.nodes, (node) => node.id),
    edges: diffBy(prev.edges, next.edges, edgeId),
  };
}

// Share of nodes that changed, relative to the bigger of the two graphs
export function changeRatio(
  d: GraphDiff,
  prevCount: number,
  nextCount: number,
): number {
  const total = Math.max(prevCount, nextCount);
  if (total === 0) return 0;
  return (d.nodes.added.length + d.nodes.removed.length) / total;
}

export function needsFullLayout(
  prev: Graph,
  next: Graph,
  d: GraphDiff,
): boolean {
  if (prev.nodes.length === 0) return true; // first load
  return (
    changeRatio(d, prev.nodes.length, next.nodes.length) > RELAYOUT_THRESHOLD
  );
}
