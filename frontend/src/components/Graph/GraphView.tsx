import { Controls, MiniMap, ReactFlow, useReactFlow } from '@xyflow/react';
import "@xyflow/react/dist/style.css";
import { useEffect, useMemo } from 'react';

import type { Graph } from '../../types/graph';
import { layout } from './layout';
import { ClassNode } from './nodes/ClassNode';
import { FunctionNode } from './nodes/FunctionNode';
import { toFlow, type FlowNode } from './toFlow';

export interface GraphViewProps {
  graph: Graph;
  onNodeClick?: (nodeId: string) => void;
  highlightedNodeId?: string | null;
  dimmed?: boolean;
}

// Outside the component so React Flow doesn't see new node types every render
const nodeTypes = { function: FunctionNode, class: ClassNode };

export function GraphView({ graph, onNodeClick, highlightedNodeId, dimmed = false }: GraphViewProps) {
  // Layout only re-runs when the graph changes, not when the highlight changes
  const { nodes: laidOut, edges } = useMemo(() => {
    const flow = toFlow(graph);
    return { nodes: layout(flow.nodes, flow.edges), edges: flow.edges };
  }, [graph]);

  const nodes = useMemo(
    () =>
      laidOut.map((node) => 
        node.id === highlightedNodeId ? { ...node, className: "is-highlighted" } : node, 
      ),
    [laidOut, highlightedNodeId],
  );

  return (
    <div className={dimmed ? "graph-view graph-view--dimmed" : "graph-view"}>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        onNodeClick={(_, node) => onNodeClick?.(node.id)}
        nodesDraggable={false}
        nodesConnectable={false}
        forceColorMode="dark"
        minZoom={0.1}
        fitView
        fitViewOptions={{ padding: 0.2 }}
        panActivationKeyCode={null}
      >
        <FitViewOnChange nodes={laidOut} />
        <Controls showInteractive={false} />
        <MiniMap pannable zoomable nodeColor="#4a90e2" maskColor="rgba(0, 0, 0, 0.6)" />
      </ReactFlow>
    </div>
  );
}

// The fitView prop only runs on first load, so refit whenever a new graph is laid out
function FitViewOnChange({ nodes }: { nodes: FlowNode[] }) {
  const { fitView } = useReactFlow();

  useEffect(() => {
    const frame = requestAnimationFrame(() => void fitView({ padding: 0.2 }));
    return () => cancelAnimationFrame(frame);
  }, [nodes, fitView]);

  return null;
}