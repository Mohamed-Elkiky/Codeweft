import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CodeEditor, CURSOR_DEBOUNCE_MS } from "./CodeEditor";

type CursorListener = (event: { position: { lineNumber: number } }) => void;

// Fake Monaco: just enough for decorations and cursor events
const fake = vi.hoisted(() => {
  const state = { listener: null as CursorListener | null };
  const decorations = { clear: vi.fn() };
  const editor = {
    getModel: () => null,
    revealLineInCenter: vi.fn(),
    createDecorationsCollection: vi.fn(() => decorations),
    onDidChangeCursorPosition: (listener: CursorListener) => {
      state.listener = listener;
      return { dispose: () => (state.listener = null) };
    },
  };
  return { state, decorations, editor };
});

vi.mock("@monaco-editor/react", async () => {
  const { useEffect } = await import("react");

  function MockEditor({
    onMount,
  }: {
    onMount: (editor: unknown, monaco: unknown) => void;
  }) {
    // Mount once, like the real editor
    // eslint-disable-next-line react-hooks/exhaustive-deps
    useEffect(() => onMount(fake.editor, {}), []);
    return null;
  }

  return { default: MockEditor };
});

const moveCursorTo = (lineNumber: number) =>
  fake.state.listener?.({ position: { lineNumber } });

describe("CodeEditor selection", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    vi.useRealTimers();
  });

  it("scrolls to the highlighted lines and decorates them", () => {
    render(
      <CodeEditor
        value=""
        onChange={() => {}}
        highlightedLines={{ start: 3, end: 5 }}
      />,
    );

    expect(fake.editor.revealLineInCenter).toHaveBeenCalledWith(3);
    expect(fake.editor.createDecorationsCollection).toHaveBeenCalledWith([
      expect.objectContaining({
        range: {
          startLineNumber: 3,
          startColumn: 1,
          endLineNumber: 5,
          endColumn: 1,
        },
      }),
    ]);
  });

  it("removes the highlight when there are no lines to highlight", () => {
    const { rerender } = render(
      <CodeEditor
        value=""
        onChange={() => {}}
        highlightedLines={{ start: 3, end: 5 }}
      />,
    );
    rerender(
      <CodeEditor value="" onChange={() => {}} highlightedLines={null} />,
    );

    expect(fake.decorations.clear).toHaveBeenCalledTimes(1);
  });

  it("reports only the last cursor line once it stops moving", () => {
    const onCursorLineChange = vi.fn();
    render(
      <CodeEditor
        value=""
        onChange={() => {}}
        onCursorLineChange={onCursorLineChange}
      />,
    );

    moveCursorTo(1);
    moveCursorTo(2);
    vi.advanceTimersByTime(CURSOR_DEBOUNCE_MS - 1);
    expect(onCursorLineChange).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(onCursorLineChange.mock.calls).toEqual([[2]]);
  });
});
