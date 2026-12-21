import Editor, { type Monaco, type OnMount } from "@monaco-editor/react";
import { useEffect, useState } from "react";

import type { GraphError } from "../../types/graph";

// The Monaco editor instance, exposed so the parent can add decorations (COD-25)
export type EditorInstance = Parameters<OnMount>[0];
type MarkerData = Parameters<Monaco["editor"]["setModelMarkers"]>[2][number];

// 1-based, inclusive
export interface LineRange {
  start: number;
  end: number;
}

export interface CodeEditorProps {
  value: string;
  onChange: (value: string) => void;
  onMount?: (editor: EditorInstance, monaco: Monaco) => void;
  // Syntax errors to show as red squiggles
  errors?: GraphError[];
  // Lines to scroll to and highlight. A new object scrolls again, even for the same lines
  highlightedLines?: LineRange | null;
  // Called with the cursor's line once it stops moving. Keep it stable (useCallback)
  onCursorLineChange?: (line: number) => void;
}

export const MARKER_OWNER = "codeweft";
export const CURSOR_DEBOUNCE_MS = 100;
const NO_ERRORS: GraphError[] = [];

export function CodeEditor({
  value,
  onChange,
  onMount,
  errors = NO_ERRORS,
  highlightedLines = null,
  onCursorLineChange,
}: CodeEditorProps) {
  const [editor, setEditor] = useState<EditorInstance | null>(null);
  const [monaco, setMonaco] = useState<Monaco | null>(null);

  // Replace our markers whenever the errors change ([] clears them)
  useEffect(() => {
    const model = editor?.getModel();
    if (!monaco || !model) return;
    monaco.editor.setModelMarkers(
      model,
      MARKER_OWNER,
      errors.map((error) => toMarker(error, monaco)),
    );
  }, [editor, monaco, errors]);

  // Scrolling doesn't move the cursor, so this never triggers onCursorLineChange
  useEffect(() => {
    if (!editor || !highlightedLines) return;
    const { start, end } = highlightedLines;
    editor.revealLineInCenter(start);
    const decorations = editor.createDecorationsCollection([
      {
        range: {
          startLineNumber: start,
          startColumn: 1,
          endLineNumber: end,
          endColumn: 1,
        },
        options: { isWholeLine: true, className: "code-editor__highlight" },
      },
    ]);
    return () => decorations.clear();
  }, [editor, highlightedLines]);

  useEffect(() => {
    if (!editor || !onCursorLineChange) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const subscription = editor.onDidChangeCursorPosition(({ position }) => {
      clearTimeout(timer);
      timer = setTimeout(
        () => onCursorLineChange(position.lineNumber),
        CURSOR_DEBOUNCE_MS,
      );
    });
    return () => {
      clearTimeout(timer);
      subscription.dispose();
    };
  }, [editor, onCursorLineChange]);

  return (
    <div className="code-editor">
      <Editor
        height="100%"
        language="python"
        theme="vs-dark"
        value={value}
        onChange={(next) => onChange(next ?? "")}
        onMount={(mountedEditor, mountedMonaco) => {
          setEditor(mountedEditor);
          setMonaco(mountedMonaco);
          onMount?.(mountedEditor, mountedMonaco);
        }}
        options={{
          ariaLabel: "Code editor",
          minimap: { enabled: false },
          fontSize: 14,
          wordWrap: "on",
          automaticLayout: true,
          scrollBeyondLastLine: false,
        }}
      />
    </div>
  );
}

// Python and Monaco both count columns from 1, and end_column is exclusive in both
export function toMarker(error: GraphError, monaco: Monaco): MarkerData {
  const endLineNumber = error.end_line ?? error.line;
  let endColumn = error.end_column ?? error.column + 1;
  // A zero-width range wouldn't show a squiggle, so cover at least one character
  if (endLineNumber === error.line && endColumn <= error.column) {
    endColumn = error.column + 1;
  }
  return {
    severity: monaco.MarkerSeverity.Error,
    message: error.message,
    startLineNumber: error.line,
    startColumn: error.column,
    endLineNumber,
    endColumn,
  };
}
