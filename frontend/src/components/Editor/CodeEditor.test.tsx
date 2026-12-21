import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { CodeEditor, MARKER_OWNER } from "./CodeEditor";

// Fake Monaco: just enough for setModelMarkers
const fake = vi.hoisted(() => {
    const model = { id: "model" };
    return {
        model,
        editor: { getModel: () => model },
        monaco: { editor: { setModelMarkers: vi.fn() }, MarkerSeverity: { Error: 8 } },
    };
});

vi.mock("@monaco-editor/react", async () => {
    const { useEffect } = await import("react");
    
    function MockEditor({ onMount }: { onMount: (editor: unknown, monaco: unknown) => void }) {
        useEffect(() => onMount(fake.editor, fake.monaco), [onMount]);
        return null;
    }

    return {default: MockEditor};
});

const lastMarkers = () => fake.monaco.editor.setModelMarkers.mock.lastCall;

describe("CodeEditor markers", () => {
    afterEach(() => {
        cleanup();
        fake.monaco.editor.setModelMarkers.mockClear();
    });

    it("puts a squiggle on the error range", () => {
        const error = { message: "expected ':'", line: 2, column: 5, end_line: 2, end_column: 9 };
        render(<CodeEditor value="" onChange={() => {}} errors={[error]} />);

        expect(lastMarkers()).toEqual([
            fake.model,
            MARKER_OWNER,
            [
                {
                    severity: 8,
                    message: "expected ':'",
                    startLineNumber: 2,
                    startColumn: 5,
                    endLineNumber: 2,
                    endColumn: 9,
                },
            ],
        ]);
    });

    it("covers at least one character when there's no end position", () => {
        const error = { message: "invalid syntax", line: 3, column: 7 };
        render(<CodeEditor value="" onChange={() => {}} errors={[error]} />);

        expect(lastMarkers()?.[2][0]).toMatchObject({ startColumn: 7, endLineNumber: 3, endColumn: 8 });
    });

    it("clears the squiggles once the code parses", () => {
        const error = { message: "invalid syntax", line: 1, column: 7 };
        const { rerender } = render(<CodeEditor value="" onChange={() => {}} errors={[error]} />);

        rerender(<CodeEditor value="" onChange={() => {}} errors={[]} />);

        expect(lastMarkers()?.[2]).toEqual([]);
    });
});