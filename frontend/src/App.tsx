import { useEffect, useState } from "react";

import { CodeEditor } from "./components/Editor/CodeEditor";
import { GraphView } from "./components/Graph/GraphView";
import { SplitPane } from "./components/Layout/SplitPane";
import { getHealth } from "./lib/api";
import type { Graph } from "./types/graph";

type HealthStatus = "checking" | "ok" | "down";

const EMPTY_GRAPH: Graph = { version: "1", nodes: [], edges: [], errors: [] };
const STARTER_CODE = "def greet(name):\n    return name\n";

export function App() {
  const [code, setCode] = useState(STARTER_CODE);
  const [health, setHealth] = useState<HealthStatus>("checking");

  useEffect(() => {
    const controller = new AbortController();
    getHealth(controller.signal)
      .then(() => setHealth("ok"))
      .catch(() => {
        if (!controller.signal.aborted) setHealth("down");
      });
    return () => controller.abort();
  }, []);

  return (
    <div className="app">
      <main className="app__main">
        <SplitPane
          left={<CodeEditor value={code} onChange={setCode} />}
          right={<GraphView graph={EMPTY_GRAPH} />}
        />
      </main>
      <footer className="app__footer">{`backend: ${health}`}</footer>
    </div>
  );
}