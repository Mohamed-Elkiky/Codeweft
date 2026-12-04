import { useEffect, useRef, useState } from "react";

import { CodeEditor, type EditorInstance } from "./components/Editor/CodeEditor";
import { GraphView } from "./components/Graph/GraphView";
import { SplitPane } from "./components/Layout/SplitPane";
import { analyze, getHealth } from "./lib/api";
import { STARTER_CODE } from "./lib/starterCode";
import type { Graph } from "./types/graph";

type HealthStatus = "checking" | "ok" | "down";

const EMPTY_GRAPH: Graph = { version: "1", nodes: [], edges: [], errors: [] };

export function App() {
  const [code, setCode] = useState(STARTER_CODE);
  const [health, setHealth] = useState<HealthStatus>("checking");
  const [graph, setGraph] = useState<Graph>(EMPTY_GRAPH);
  const [analysing, setAnalysing] = useState(false);
  const [error, setError] = useState<string | null>(null);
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

  async function handleAnalyze() {
    setAnalysing(true);
    setError(null);
    try {
      setGraph(await analyze(code));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setAnalysing(false);
    }
  }

  return (
    <div className="app">
      <header className="app__toolbar">
        <button
          type="button"
          className="app__button"
          onClick={() => void handleAnalyze()}
          disabled={analysing}
          >
          {analysing ? "Analysing..." : "Analyze"}
        </button>
        {error && (
          <p className="app__error" role="alert">
            {error}
          </p>
        )}
      </header>
      <main className="app__main">
        <SplitPane
          left={
            <CodeEditor
              value={code}
              onChange={setCode}
              onMount={(editor) => {
                editorRef.current = editor;
              }}
            />
          }
          right={
            <div className="graph-pane">
              <GraphView graph={graph} />
              {/* Temporary until COD-20 renders the graph */}
              <pre className="graph-json" aria-label="Graph JSON">
                {JSON.stringify(graph, null, 2)}
              </pre>
            </div>
          }
        />
      </main>
      <footer className="app__footer">{`backend: ${health}`}</footer>
    </div>
  );
}