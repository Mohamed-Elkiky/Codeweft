export type NodeType = "module" | "class" | "function" | "method";
export type EdgeType = "call" | "contains";

export interface GraphNode {
  id: string;
  type: NodeType;
  name: string;
  file: string;
  line_start: number;
  line_end: number;
  parent: string | null;
  meta?: Record<string, unknown>;
}

export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  type: EdgeType;
  meta?: Record<string, unknown>;
}

export interface GraphError {
  message: string;
  line: number;
  column: number;
  end_line?: number;
  end_column?: number;
}

export interface Graph {
  version: "1";
  nodes: GraphNode[];
  edges: GraphEdge[];
  errors: GraphError[];
}