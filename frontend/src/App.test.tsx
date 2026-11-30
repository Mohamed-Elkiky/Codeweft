import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { App } from "./App";

describe("App", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("renders both panes and shows backend health", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ status: "ok", version: "0.1.0" }))),
    );

    render(<App />);

    expect(screen.getByLabelText("Code editor")).toBeTruthy();
    expect(screen.getByText(/Graph placeholder/)).toBeTruthy();
    expect(await screen.findByText("backend: ok")).toBeTruthy();
  });
});