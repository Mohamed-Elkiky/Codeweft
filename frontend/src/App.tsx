import { useCallback, useEffect, useState } from "react";

import { CodeEditor, type LineRange } from "./components/Editor/CodeEditor";
import { GraphView } from "./components/Graph/GraphView";
import { SplitPane } from "./components/Layout/SplitPane";
import { getHealth } from "./lib/api";
import { findNodeAtLine } from "./lib/findNodeAtLine";
import { STARTER_CODE } from "./lib/starterCode";
import { useAnalyzeSocket } from "./lib/useAnalyzeSocket";

type HealthStatus = "checking" | "ok" | "down";

export function App() {
  const [code, setCode] = useState(STARTER_CODE);
  const [health, setHealth] = useState<HealthStatus>("checking");
  const { graph, status, errors, error } = useAnalyzeSocket(code);

  // Graph -> code: the clicked node and its lines, until the cursor next moves
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [highlightedLines, setHighlightedLines] = useState<LineRange | null>(
    null,
  );
  // Code -> graph: the line the cursor is on
  const [cursorLine, setCursorLine] = useState<number | null>(null);

  const handleNodeClick = (nodeId: string) => {
    const node = graph.nodes.find((candidate) => candidate.id === nodeId);
    if (!node) return;
    setSelectedNodeId(nodeId);
    setHighlightedLines({ start: node.line_start, end: node.line_end });
  };

  const handleCursorLineChange = useCallback((line: number) => {
    setCursorLine(line);
    setSelectedNodeId(null);
    setHighlightedLines(null);
  }, []);

  // With a syntax error the graph is older than the code, so its lines can't be trusted
  const nodeAtCursor =
    cursorLine !== null && errors.length === 0
      ? findNodeAtLine(graph, cursorLine)
      : null;
  const highlightedNodeId = selectedNodeId ?? nodeAtCursor?.id ?? null;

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
    error ??
    (parseError
      ? `Syntax error on line ${parseError.line}: ${parseError.message}`
      : null);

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
              highlightedLines={highlightedLines}
              onCursorLineChange={handleCursorLineChange}
            />
          }
          right={
            <GraphView
              graph={graph}
              dimmed={errors.length > 0}
              onNodeClick={handleNodeClick}
              highlightedNodeId={highlightedNodeId}
            />
          }
        />
      </main>
      <footer className="app__footer">{`backend: ${health}`}</footer>
    </div>
  );
}
