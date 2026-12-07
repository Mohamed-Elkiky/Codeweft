import { MarkerType, type Edge, type Node } from "@xyflow/react";

import type { Graph } from "../../types/graph";

export type FunctionNodeData = {
    name: string;
    kind: "function" | "method";
    isAsync: boolean;
};

export type ClassNodeData = {
    name: string;
}

export type FunctionFlowNode = Node<FunctionNodeData, "function">;
export type ClassFlowNode = Node<ClassNodeData, "class">;
export type FlowNode = FunctionFlowNode | ClassFlowNode;
export type FlowEdge = Edge;

// Converts our Graph JSON into React Flow nodes/edges (positions come from layout.ts).
// - The module node isn't drawn (it would just be a box around everything)
// - `contains` edges aren't drawn: methods get `parentId` so they sit inside their class
// - Nested functions are drawn as normal top-level nodes (proper nesting is COD-26)
export function toFlow(graph: Graph): { nodes: FlowNode[]; edges: FlowEdge[] } {
    const byId = new Map(graph.nodes.map((node) => [node.id, node]));
    const nodes: FlowNode[] = [];

    for (const node of graph.nodes) {
        if (node.type === "module") continue;

        if (node.type === "class") {
            nodes.push({
                id: node.id,
                type: "class",
                position: { x: 0, y: 0 },
                data: { name: node.name },
            });
            continue;
        }

        const flowNode: FunctionFlowNode = {
            id: node.id,
            type: "function",
            position: { x: 0, y: 0 },
            data: {
                name: node.name,
                kind: node.type === "method" ? "method" : "function",
                isAsync: node.meta?.is_async === true,
            },
        };

        const parent = node.parent ? byId.get(node.parent) : undefined;
        if (node.type === "method" && parent?.type === "class") {
            flowNode.parentId = parent.id;
            flowNode.extent = "parent";
        }
        nodes.push(flowNode);
    }

    const drawn = new Set(nodes.map((node) => node.id));
    const edges: FlowEdge[] = graph.edges
        .filter((edge) => edge.type === "call" && drawn.has(edge.source) && drawn.has(edge.target))
        .map((edge) => {
            const count = typeof edge.meta?.count === "number" ? edge.meta.count : 1;
            return {
                id: edge.id,
                source: edge.source,
                target: edge.target,
                type: "smoothstep",
                animated: false,
                markerEnd: { type: MarkerType.ArrowClosed },
                ...(count > 1 ? { label: `x${count}` } : {}),
            };
        });
    return { nodes, edges };
}