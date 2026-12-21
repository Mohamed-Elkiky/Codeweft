import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { App } from "./App";
import { useAnalyzeSocket, type AnalyzeSocketState } from "./lib/useAnalyzeSocket";
import type { Graph } from "./types/graph";

// Monaco needs a real browser, so swap it for a textarea in tests
vi.mock("@monaco-editor/react", () => ({
  default: ({
    value,
    onChange,
    options,
  }: {
    value: string;
    onChange: (value: string | undefined) => void;
    options?: { ariaLabel?: string };
  }) => (
    <textarea
      aria-label={options?.ariaLabel}
      value={value}
      onChange={(event) => onChange(event.target.value)}
    />
  ),
}));

// React Flow needs a real browser; toFlow/layout have their own tests
vi.mock("./components/Graph/GraphView", () => ({
  GraphView: ({ graph, dimmed }: { graph: { nodes: { id: string }[] }; dimmed?: boolean }) => (
    <ul aria-label="Graph" data-dimmed={dimmed ? "true" : "false"}>
      {graph.nodes.map((node) => (
        <li key={node.id}>{node.id}</li>
      ))}
    </ul>
  ),
}));

// The socket hook has its own tests; here we only check what App does with its result
vi.mock("./lib/useAnalyzeSocket", () => ({ useAnalyzeSocket: vi.fn() }));

const GRAPH: Graph = {
  version: "1",
  nodes: [
    {
      id: "main.Cart",
      type: "class",
      name: "Cart",
      file: "main.py",
      line_start: 1,
      line_end: 3,
      parent: null,
    },
  ],
  edges: [],
  errors: [],
};

function mockSocket(state: Partial<AnalyzeSocketState> = {}) {
  vi.mocked(useAnalyzeSocket).mockReturnValue({
    graph: GRAPH,
    status: "open",
    errors: [],
    error: null,
    ...state,
  });
}

describe("App", () => {
  beforeEach(() => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ status: "ok", version: "0.1.0" }))),
    );
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("shows the starter code, the live graph and backend health", async () => {
    mockSocket();
    render(<App />);

    const editor = screen.getByLabelText("Code editor") as HTMLTextAreaElement;
    expect(editor.value).toContain("class Cart");
    expect(vi.mocked(useAnalyzeSocket)).toHaveBeenCalledWith(editor.value);
    expect(screen.getByText("main.Cart")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Analyze" })).toBeNull();
    expect(await screen.findByText("backend: ok")).toBeTruthy();
  });

  it("shows a badge while reconnecting", async () => {
    mockSocket({ status: "reconnecting" });
    render(<App />);
    
    expect(screen.getByRole("status").textContent).toBe("Reconnecting...");
    await screen.findByText("backend: ok");
  });

  it("shows the first syntax error", async () => {
    mockSocket({ errors: [{ message: "invalid syntax", line: 3, column: 5 }] });
    render(<App />);

    expect(screen.getByRole("alert").textContent).toBe("Syntax error on line 3: invalid syntax");
    expect(screen.getByText("main.Cart")).toBeTruthy(); // last good graph stays
    expect(screen.getByLabelText("Graph").getAttribute("data-dimmed")).toBe("true");
    await screen.findByText("backend: ok");
  });

  it("shows server errors", async () => {
    mockSocket({ error: "code is 120000 bytes, the limit is 100000" });
    render(<App />);

    expect(screen.getByRole("alert").textContent).toContain("the limit is 100000");
    await screen.findByText("backend: ok");
  });
});