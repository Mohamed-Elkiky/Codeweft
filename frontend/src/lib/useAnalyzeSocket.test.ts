import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DEBOUNCE_MS, WS_URL, useAnalyzeSocket } from "./useAnalyzeSocket";

// Fake WebSocket: the test plays the server with open(), reply() and drop()
class MockSocket {
  static OPEN = 1;
  static instances: MockSocket[] = [];

  url: string;
  readyState = 0;
  sent: unknown[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;

  constructor(url: string) {
    this.url = url;
    MockSocket.instances.push(this);
  }

  send(data: string) {
    this.sent.push(JSON.parse(data));
  }

  close() {
    this.readyState = 3;
    this.onclose?.();
  }

  open() {
    this.readyState = MockSocket.OPEN;
    this.onopen?.();
  }

  reply(data: unknown) {
    this.onmessage?.({ data: JSON.stringify(data) });
  }

  drop() {
    this.readyState = 3;
    this.onclose?.();
  }
}

const latest = () => MockSocket.instances[MockSocket.instances.length - 1];

function graphWith(id: string, errors: unknown[] = []) {
  return {
    version: "1",
    nodes: [
      {
        id,
        type: "function",
        name: id,
        file: "main.py",
        line_start: 1,
        line_end: 1,
        parent: null,
      },
    ],
    edges: [],
    errors,
  };
}

describe("useAnalyzeSocket", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    MockSocket.instances = [];
    vi.stubGlobal("WebSocket", MockSocket);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("connects and sends the current code as soon as it opens", () => {
    const { result } = renderHook(() => useAnalyzeSocket("a()"));
    expect(latest().url).toBe(WS_URL);
    expect(result.current.status).toBe("connecting");

    act(() => latest().open());

    expect(result.current.status).toBe("open");
    expect(latest().sent).toEqual([{ type: "analyze", seq: 1, code: "a()" }]);
  });

  it("debounces typing and only sends the latest code", () => {
    const { rerender } = renderHook(({ code }) => useAnalyzeSocket(code), {
      initialProps: { code: "a" },
    });
    act(() => latest().open());

    rerender({ code: "ab" });
    rerender({ code: "abc" });
    act(() => vi.advanceTimersByTime(DEBOUNCE_MS - 1));
    expect(latest().sent).toHaveLength(1);

    act(() => vi.advanceTimersByTime(1));
    expect(latest().sent).toEqual([
      { type: "analyze", seq: 1, code: "a" },
      { type: "analyze", seq: 2, code: "abc" },
    ]);
  });

  it("ignores replies older than the latest one received", () => {
    const { result } = renderHook(() => useAnalyzeSocket("a()"));
    act(() => latest().open());

    act(() =>
      latest().reply({ type: "graph", seq: 3, graph: graphWith("main.new") }),
    );
    act(() =>
      latest().reply({ type: "graph", seq: 2, graph: graphWith("main.old") }),
    );

    expect(result.current.graph.nodes[0].id).toBe("main.new");
  });

  it("exposes parse errors and server errors", () => {
    const { result } = renderHook(() => useAnalyzeSocket("a()"));
    act(() => latest().open());

    const syntaxError = { message: "invalid syntax", line: 1, column: 1 };
    act(() =>
      latest().reply({
        type: "graph",
        seq: 1,
        graph: graphWith("main.a", [syntaxError]),
      }),
    );
    expect(result.current.errors).toEqual([syntaxError]);
    expect(result.current.error).toBeNull();

    act(() =>
      latest().reply({ type: "error", seq: 2, message: "code is too big" }),
    );
    expect(result.current.error).toBe("code is too big");
  });

  it("reconnects with backoff and resends the code", () => {
    const { result } = renderHook(() => useAnalyzeSocket("a()"));
    act(() => latest().open());
    act(() => latest().drop());
    expect(result.current.status).toBe("reconnecting");

    act(() => vi.advanceTimersByTime(999));
    expect(MockSocket.instances).toHaveLength(1);
    act(() => vi.advanceTimersByTime(1));
    expect(MockSocket.instances).toHaveLength(2);

    // Still down: the next wait doubles to 2s
    act(() => latest().drop());
    act(() => vi.advanceTimersByTime(1999));
    expect(MockSocket.instances).toHaveLength(2);
    act(() => vi.advanceTimersByTime(1));
    expect(MockSocket.instances).toHaveLength(3);

    act(() => latest().open());
    expect(result.current.status).toBe("open");
    expect(latest().sent).toEqual([{ type: "analyze", seq: 2, code: "a()" }]);
  });

  it("closes the socket on unmount and doesn't reconnect", () => {
    const { unmount } = renderHook(() => useAnalyzeSocket("a()"));
    act(() => latest().open());

    unmount();
    expect(latest().readyState).toBe(3);

    act(() => vi.advanceTimersByTime(20_000));
    expect(MockSocket.instances).toHaveLength(1);
  });

  it("keeps the last good graph while the code has syntax errors", () => {
    const { result } = renderHook(() => useAnalyzeSocket("a()"));
    act(() => latest().open());
    act(() => latest().reply({ type: "graph", seq: 1, graph: graphWith("main.good") }));

    const syntaxError = { message: "invalid syntax", line: 1, column: 1 };
    const broken = { version: "1", nodes: [], edges: [], errors: [syntaxError] };
    act(() => latest().reply({ type: "graph", seq: 2, graph: broken }));
    expect(result.current.graph.nodes[0].id).toBe("main.good");
    expect(result.current.errors).toEqual([syntaxError]);

    act(() => latest().reply({ type: "graph", seq: 3, graph: graphWith("main.fixed") }));
    expect(result.current.graph.nodes[0].id).toBe("main.fixed");
    expect(result.current.errors).toEqual([]);
  });
});
