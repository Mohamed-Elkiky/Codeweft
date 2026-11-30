import type { Graph } from "../../types/graph";

export interface GraphViewProps {
  graph: Graph;
  onNodeClick?: (nodeId: string) => void;
  highlightedNodeId?: string | null;
}

export function GraphView({ graph, onNodeClick, highlightedNodeId }: GraphViewProps) {
  return (
    <div className="graph-view">
      <p>
        Graph placeholder: {graph.nodes.length} nodes, {graph.edges.length} edges
      </p>
      <ul>
        {graph.nodes.map((node) => (
          <li key={node.id}>
            <button
              type="button"
              className={node.id === highlightedNodeId ? "is-highlighted" : undefined}
              onClick={() => onNodeClick?.(node.id)}
            >
              {node.name}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}