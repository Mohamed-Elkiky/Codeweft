import {
  Controls,
  MiniMap,
  Panel,
  ReactFlow,
  useReactFlow,
  type XYPosition,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { useEffect, useMemo, useState } from "react";

import type { Graph } from "../../types/graph";
import { diff, needsFullLayout } from "./diff";
import { layout, positionsOf, stableLayout } from "./layout";
import { ClassNode } from "./nodes/ClassNode";
import { FunctionNode } from "./nodes/FunctionNode";
import { toFlow, type FlowEdge, type FlowNode } from "./toFlow";

export interface GraphViewProps {
  graph: Graph;
  onNodeClick?: (nodeId: string) => void;
  highlightedNodeId?: string | null;
}

// Outside the component so React Flow doesn't see new node types every render
const nodeTypes = { function: FunctionNode, class: ClassNode };

const EXIT_MS = 200;

interface LayoutState {
  graph: Graph; // last graph without errors that was laid out
  nodes: FlowNode[];
  edges: FlowEdge[];
  positions: Map<string, XYPosition>; // remembers removed boxes too, so they come back in place
  entering: Set<string>;
  exiting: FlowNode[];
  fitKey: number; // bumps when the camera should refit
}

function fullLayout(graph: Graph, fitKey: number): LayoutState {
  const flow = toFlow(graph);
  const nodes = layout(flow.nodes, flow.edges);
  return {
    graph,
    nodes,
    edges: flow.edges,
    positions: positionsOf(nodes),
    entering: new Set(),
    exiting: [],
    fitKey: fitKey + 1,
  };
}

function nextLayout(state: LayoutState, graph: Graph): LayoutState {
  const d = diff(state.graph, graph);
  if (needsFullLayout(state.graph, graph, d))
    return fullLayout(graph, state.fitKey);

  const flow = toFlow(graph);
  const kept = new Set(d.nodes.kept.map((node) => node.id));
  const nodes = stableLayout(flow.nodes, flow.edges, state.positions, kept);
  const removed = new Set(d.nodes.removed.map((node) => node.id));
  return {
    graph,
    nodes,
    edges: flow.edges,
    positions: new Map([...state.positions, ...positionsOf(nodes)]),
    entering: new Set(d.nodes.added.map((node) => node.id)),
    exiting: state.nodes.filter((node) => removed.has(node.id)),
    fitKey: state.fitKey,
  };
}

export function GraphView({
  graph,
  onNodeClick,
  highlightedNodeId,
}: GraphViewProps) {
  const [state, setState] = useState(() => fullLayout(graph, 0));
  const [seen, setSeen] = useState(graph);

  // Lay out new graphs during render (React's "previous props" pattern).
  // Graphs with syntax errors are skipped so fixing a typo doesn't re-layout.
  if (graph !== seen) {
    setSeen(graph);
    if (graph.errors.length === 0) setState(nextLayout(state, graph));
  }

  // Drop removed nodes once their fade-out has played
  useEffect(() => {
    if (state.exiting.length === 0) return;
    const exiting = state.exiting;
    const timer = setTimeout(
      () =>
        setState((s) => (s.exiting === exiting ? { ...s, exiting: [] } : s)),
      EXIT_MS,
    );
    return () => clearTimeout(timer);
  }, [state.exiting]);

  const hidden = seen.errors.length > 0; // keeping the old graph on errors is COD-24

  const nodes = useMemo(() => {
    if (hidden) return [];
    const live = new Set(state.nodes.map((node) => node.id));
    const exiting = state.exiting
      .filter((node) => !live.has(node.id))
      .map((node) => ({ ...node, className: "node-exit", selectable: false }));
    return [...state.nodes, ...exiting].map((node) => {
      const className = [
        node.className,
        state.entering.has(node.id) && "node-enter",
        node.id === highlightedNodeId && "is-highlighted",
      ]
        .filter(Boolean)
        .join(" ");
      return className ? { ...node, className } : node;
    });
  }, [hidden, state, highlightedNodeId]);

  return (
    <div className="graph-view">
      <ReactFlow
        nodes={nodes}
        edges={hidden ? [] : state.edges}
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
        <FitViewOnChange fitKey={state.fitKey} />
        <Panel position="top-right">
          <button
            type="button"
            className="graph-view__relayout"
            onClick={() => setState((s) => fullLayout(s.graph, s.fitKey))}
          >
            Re-layout
          </button>
        </Panel>
        <Controls showInteractive={false} />
        <MiniMap
          pannable
          zoomable
          nodeColor="#4a90e2"
          maskColor="rgba(0, 0, 0, 0.6)"
        />
      </ReactFlow>
    </div>
  );
}

// Only refit on a full layout, so small edits don't move the camera
function FitViewOnChange({ fitKey }: { fitKey: number }) {
  const { fitView } = useReactFlow();

  useEffect(() => {
    const frame = requestAnimationFrame(() => void fitView({ padding: 0.2 }));
    return () => cancelAnimationFrame(frame);
  }, [fitKey, fitView]);

  return null;
}
