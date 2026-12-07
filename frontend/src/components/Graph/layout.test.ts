// @vitest-environment node

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import type { Graph } from "../../types/graph";
import { layout } from "./layout";
import { toFlow } from "./toFlow";

const example = JSON.parse(
    readFileSync(new URL("../../../../docs/examples/class_methods.json", import.meta.url), "utf-8"),
) as Graph;

function render(graph: Graph) {
    const flow = toFlow(graph);
    return { nodes: layout(flow.nodes, flow.edges), edges: flow.edges };
}

describe("toFlow + layout", () => {
    it("matches the snapshot for class_methods.json", () => {
        expect(render(example)).toMatchSnapshot();
    });

    it("skips the module node and contains edges", () => {
        const { nodes, edges } = render(example);
        expect(nodes.map((n) => n.id)).not.toContain("main");
        expect(edges.every((e) => !e.id.endsWith(":contains"))).toBe(true);
        expect(edges).toHaveLength(2);
    });

    it("puts methods inside their class and nested functions at the top level", () => {
        const { nodes } = render(example);
        const parentOf = Object.fromEntries(nodes.map((n) => [n.id, n.parentId]));
        expect(parentOf["main.Shop.__init__"]).toBe("main.Shop");
        expect(parentOf["main.Shop.add"]).toBe("main.Shop");
        expect(parentOf["main.Shop.checkout"]).toBe("main.Shop");
        expect(parentOf["main.Shop.checkout.<locals>.total"]).toBeUndefined();
        expect(parentOf["main.run"]).toBeUndefined();
    });

    it("lays out top-level nodes without overlaps", () => {
        const boxes = render(example).nodes.filter((n) => !n.parentId);
        for (const a of boxes) {
            for (const b of boxes) {
                if (a === b) continue;
                const overlaps = 
                    a.position.x < b.position.x + (b.width ?? 0) &&
                    b.position.x < a.position.x + (a.width ?? 0) &&
                    a.position.y < b.position.y + (b.height ?? 0) &&
                    b.position.y < a.position.y + (a.height ?? 0);
                expect(overlaps, `${a.id} overlaps ${b.id}`).toBe(false);
            }
        }
    });

    it("labels edges with the call count when it's more than 1", () => {
        const graph: Graph = {
            ...example,
            edges: [
                {
                    id: "main.run->main.Shop.__init__:call",
                    source: "main.run",
                    target: "main.Shop.__init__",
                    type: "call",
                    meta: { count: 3 },
                },
            ],
        };
        expect(render(graph).edges[0].label).toBe("x3");
    });
});