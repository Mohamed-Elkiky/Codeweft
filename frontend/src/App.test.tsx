import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { App } from "./App";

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

const HEALTH = { status: "ok", version: "0.1.0" };
const GRAPH = {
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

function stubFetch(analyzeBody: unknown) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      const body = String(url).endsWith("/health") ? HEALTH : analyzeBody;
      return new Response(JSON.stringify(body));
    }),
  );
}

describe("App", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("loads the starter code and shows backend health", async () => {
    stubFetch(GRAPH);
    render(<App />);

    const editor = screen.getByLabelText("Code editor") as HTMLTextAreaElement;
    expect(editor.value).toContain("class Cart");
    expect(screen.getByText(/Graph placeholder/)).toBeTruthy();
    expect(await screen.findByText("backend: ok")).toBeTruthy();
  });

  it("shows the graph JSON after clicking Analyze", async () => {
    stubFetch(GRAPH);
    render(<App />);

    fireEvent.click(screen.getByRole("button", { name: "Analyze" }));

    await waitFor(() => 
      expect(screen.getByLabelText("Graph JSON").textContent).toContain("main.Cart"),
    );
  });

  it("shows a readable error when the backend is down", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("Failed to fetch");
      }),
    );
    render(<App />);

    fireEvent.click(screen.getByRole("button", { name: "Analyze" }));

    expect((await screen.findByRole("alert")).textContent).toContain(
      "Can't reach the backend",
    );
  });
});