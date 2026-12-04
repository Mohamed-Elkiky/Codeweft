import Editor, { type OnMount } from "@monaco-editor/react";

// The Monaco editor instance, exposed so the parent can add decorations later (COD-24/25)
export type EditorInstance = Parameters<OnMount>[0];

export interface CodeEditorProps {
  value: string;
  onChange: (value: string) => void;
  onMount?: (editor: EditorInstance) => void;
}

export function CodeEditor({ value, onChange, onMount }: CodeEditorProps) {
  return (
    <div className="code-editor">
      <Editor
        height="100%"
        language="python"
        theme="vs-dark"
        value={value}
        onChange={(next) => onChange(next ?? "")}
        onMount={(editor) => onMount?.(editor)}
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