import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { App } from "./App";
import type { CodeEditorProps } from "./components/Editor/CodeEditor";
import type { GraphViewProps } from "./components/Graph/GraphView";
import { useAnalyzeSocket } from "./lib/useAnalyzeSocket";
import type { Graph, GraphError } from "./types/graph";

// Both panes are faked: here we only check how App links them.
// Each "line N" button plays the cursor moving to that line.
vi.mock("./components/Editor/CodeEditor", () => ({
  CodeEditor: ({ highlightedLines, onCursorLineChange }: CodeEditorProps) => (
    <div>
      <output aria-label="Highlighted lines">
        {highlightedLines
          ? `${highlightedLines.start}-${highlightedLines.end}`
          : "none"}
      </output>
      {[2, 4, 9].map((line) => (
        <button
          key={line}
          onClick={() => onCursorLineChange?.(line)}
        >{`line ${line}`}</button>
      ))}
    </div>
  ),
}));

vi.mock("./components/Graph/GraphView", () => ({
  GraphView: ({ graph, onNodeClick, highlightedNodeId }: GraphViewProps) => (
    <div>
      <output aria-label="Highlighted node">
        {highlightedNodeId ?? "none"}
      </output>
      {graph.nodes.map((node) => (
        <button key={node.id} onClick={() => onNodeClick?.(node.id)}>
          {node.id}
        </button>
      ))}
    </div>
  ),
}));

vi.mock("./lib/useAnalyzeSocket", () => ({ useAnalyzeSocket: vi.fn() }));

const GRAPH: Graph = {
  version: "1",
  nodes: [
    {
      id: "main",
      type: "module",
      name: "main",
      file: "main.py",
      line_start: 1,
      line_end: 9,
      parent: null,
    },
    {
      id: "main.Cart",
      type: "class",
      name: "Cart",
      file: "main.py",
      line_start: 1,
      line_end: 5,
      parent: "main",
    },
    {
      id: "main.Cart.add",
      type: "method",
      name: "add",
      file: "main.py",
      line_start: 3,
      line_end: 5,
      parent: "main.Cart",
    },
  ],
  edges: [],
  errors: [],
};

function mockSocket(errors: GraphError[] = []) {
  vi.mocked(useAnalyzeSocket).mockReturnValue({
    graph: GRAPH,
    status: "open",
    errors,
    error: null,
  });
}

const click = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name }));
const highlightedNode = () =>
  screen.getByLabelText("Highlighted node").textContent;
const highlightedLines = () =>
  screen.getByLabelText("Highlighted lines").textContent;

describe("App: linking code and graph", () => {
  beforeEach(() => {
    // Never settles, so the health check doesn't update state mid-test
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise(() => {})),
    );
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("highlights a clicked node and its lines", () => {
    mockSocket();
    render(<App />);
    click("main.Cart.add");

    expect(highlightedNode()).toBe("main.Cart.add");
    expect(highlightedLines()).toBe("3-5");
  });

  it("highlights the innermost node around the cursor", () => {
    mockSocket();
    render(<App />);
    click("line 4");
    expect(highlightedNode()).toBe("main.Cart.add");

    click("line 2");
    expect(highlightedNode()).toBe("main.Cart");

    click("line 9");
    expect(highlightedNode()).toBe("none");
  });

  it("drops the clicked node's highlight once the cursor moves", () => {
    mockSocket();
    render(<App />);
    click("main.Cart.add");
    click("line 2");

    expect(highlightedNode()).toBe("main.Cart");
    expect(highlightedLines()).toBe("none");
  });

  it("doesn't follow the cursor while there's a syntax error", () => {
    mockSocket([{ message: "invalid syntax", line: 1, column: 1 }]);
    render(<App />);
    click("line 4");

    expect(highlightedNode()).toBe("none");
  });
});
