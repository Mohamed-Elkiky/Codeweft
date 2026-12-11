import { useEffect, useRef, useState } from "react";

import type { Graph, GraphError } from "../types/graph";
import { API_URL } from "./api";

// http://... -> ws://..., https://... -> wss://...
export const WS_URL = `${API_URL.replace(/^http/, "ws")}/ws/analyze`;
export const DEBOUNCE_MS = 300;
const MAX_BACKOFF_MS = 10_000;

export type SocketStatus = "connecting" | "open" | "reconnecting";

export interface AnalyzeSocketState {
    graph: Graph;
    status: SocketStatus;
    // Parse erros from the latest graph (syntax errors)
    errors: GraphError[];
    // Server-side problem with our message (e.g. code too large)
    error: string | null;
}

type Reply = 
    | { type: "graph", seq: number; graph: Graph}
    | { type: "error", seq?: number; message: string };

// Mutable connection state the socket callbacks share (kept in a red, not React state)
interface Connection {
    socket: WebSocket | null;
    code: string;
    lastSent: string | null;
    seq: number;
    latestReceived: number;
}

const EMPTY_GRAPH: Graph = { version: "1", nodes: [], edges: [], errors: [] };

// Live analysis over the /ws/analyze WebSocket (protocol in docs/schemas.md)
export function useAnalyzeSocket(code: string): AnalyzeSocketState {
    const [graph, setGraph] = useState<Graph> (EMPTY_GRAPH);
    const [status, setStatus] = useState<SocketStatus>("connecting");
    const [error, setError] = useState<string | null> (null);
    const connRef = useRef<Connection>({
        socket: null,
        code,
        lastSent: null,
        seq: 0,
        latestReceived: -1,
    })

    // Open on mount, reconnect with backoff, close on account
    useEffect(() => {
        const conn = connRef.current;
        let attempt = 0;
        let retryTimer: ReturnType<typeof setTimeout> | undefined;
        let stopped = false;

        function connect() {
            const socket = new WebSocket(WS_URL);
            conn.socket = socket;

            socket.onopen = () => {
                attempt = 0;
                setStatus("open");
                sendCode(conn, socket); // always send the current code on (re)connect
            };

            socket.onmessage = (event: MessageEvent) => {
                const reply = parseReply(event.data);
                if (!reply) return;
                if (reply.seq !== undefined) {
                    if (reply.seq < conn.latestReceived) return; // older than what we've shown
                    conn.latestReceived = reply.seq;
                }
                if (reply.type === "graph") {
                    setGraph(reply.graph);
                    setError(null);
                } else {
                    setError(reply.message);
                }
            };

            socket.onclose = () => {
                if (stopped) return;
                conn.socket = null;
                setStatus("reconnecting");
                const delay = Math.min(1000 * 2 ** attempt, MAX_BACKOFF_MS); // 1s, 2s, 4s, 8s, 10s...
                attempt += 1;
                retryTimer = setTimeout(connect,delay);
            };
        }

        connect();

        return () => {
            stopped = true;
            clearTimeout(retryTimer);
            conn.socket?.close();
            conn.socket = null;
        };
    }, []);

    // Send code once typing has paused
    useEffect(() => {
        const conn = connRef.current;
        conn.code = code;
        const timer = setTimeout(() => {
            const socket = conn.socket;
            if (socket?.readyState === WebSocket.OPEN && conn.lastSent !== code) {
                sendCode(conn, socket);
            }
        }, DEBOUNCE_MS);
        return () => clearTimeout(timer);
    }, [code]);

    return { graph, status, errors: graph.errors, error };
}

function sendCode(conn: Connection, socket: WebSocket) {
    conn.seq += 1;
    conn.lastSent = conn.code;
    socket.send(JSON.stringify({ type: "analyze", seq: conn.seq, code: conn.code }));
}

function parseReply(data: unknown): Reply | null {
    if (typeof data !== "string") return null;
    try {
        return JSON.parse(data) as Reply;
    } catch {
        return null;
    }
}