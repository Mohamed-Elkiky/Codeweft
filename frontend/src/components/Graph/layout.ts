import dagre from "@dagrejs/dagre";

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
export function layout(nodes: FlowNode[], edges: FlowEdge[]) : FlowNode[] {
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
        if (node.type !== "class") return { width: NODE_WIDTH, height: NODE_HEIGHT };
        const count = children.get(node.id)?.length ?? 0;
        const methodHeight = count * NODE_HEIGHT + Math.max(0, count - 1) * METHOD_GAP;
        return {
            width: NODE_WIDTH + 2 * CLASS_PADDING,
            height: CLASS_HEADER + methodHeight + CLASS_PADDING,
        };
    };

    const g = new dagre.graphlib.Graph();
    g.setGraph({ rankdir: "LR", nodesep: 40, ranksep: 80, marginx: 20, marginy: 20 });
    g.setDefaultEdgeLabel(() => ({}));

    for (const node of topLevel) {
        g.setNode(node.id, sizeOf(node));
    }

    // A call to/from a method counts as a call to/from its class for layout purposes
    const  boxOf = (id: string) => parentOf.get(id) ?? id;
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
            position: { x: (centre.x ?? 0) - width / 2, y: (centre.y ?? 0) - height / 2 },
            width,
            height,
        });

        (children.get(node.id) ?? []).forEach((child, index) => {
            result.push({
                ...child,
                position: { x: CLASS_PADDING, y: CLASS_HEADER + index * (NODE_HEIGHT + METHOD_GAP) },
                width: NODE_WIDTH,
                height: NODE_HEIGHT,
            });
        });
    }

    return result;
}