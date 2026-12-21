import { useEffect, useRef, useState } from "react";

import { CodeEditor, type EditorInstance } from "./components/Editor/CodeEditor";
import { GraphView } from "./components/Graph/GraphView";
import { SplitPane } from "./components/Layout/SplitPane";
import { getHealth } from "./lib/api";
import { STARTER_CODE } from "./lib/starterCode";
import { useAnalyzeSocket } from "./lib/useAnalyzeSocket";

type HealthStatus = "checking" | "ok" | "down";

export function App() {
  const [code, setCode] = useState(STARTER_CODE);
  const [health, setHealth] = useState<HealthStatus>("checking");
  const { graph, status, errors, error } = useAnalyzeSocket(code);
  // Kept for COD-24/25 (line decorations)
  const editorRef = useRef<EditorInstance | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    getHealth(controller.signal)
      .then(() => setHealth("ok"))
      .catch(() => {
        if (!controller.signal.aborted) setHealth("down");
      });
    return () => controller.abort();
  }, []);

  const parseError = errors[0];
  const message =
    error ?? (parseError ? `Syntax error on line ${parseError.line}: ${parseError.message}` : null);

  return (
    <div className="app">
      <header className="app__toolbar">
        {status !== "open" && (
          <span className="app__badge" role="status">
            {status === "connecting" ? "Connecting..." : "Reconnecting..."}
          </span>
        )}
        {message && (
          <p className="app__error" role="alert">
            {message}
          </p>
        )}
      </header>
      <main className="app__main">
        <SplitPane
          left={
            <CodeEditor
              value={code}
              onChange={setCode}
              errors={errors}
              onMount={(editor) => {
                editorRef.current = editor;
              }}
            />
          }
          right={<GraphView graph={graph} dimmed={errors.length > 0} />}
        />
      </main>
      <footer className="app__footer">{`backend: ${health}`}</footer>
    </div>
  );
}