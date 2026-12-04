import type { Graph } from "../types/graph";

export const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:8001";

export interface Health {
  status: string;
  version: string;
}

export async function getHealth(signal?: AbortSignal): Promise<Health> {
  const response = await fetch(`${API_URL}/health`, { signal });
  if (!response.ok) {
    throw new Error(`health check failed: ${response.status}`);
  }
  return (await response.json()) as Health;
}

export async function analyze(code: string, signal?: AbortSignal): Promise<Graph> {
  let response: Response;
  try {
    response = await fetch(`${API_URL}/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code }),
      signal,
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new Error(`Can't reach the backend at ${API_URL}. Is it running?`, { cause: error });
  }

  if (!response.ok) {
    throw new Error(await readError(response));
  }
  return (await response.json()) as Graph;
}

// FastAPI errors look like {"detail": "..."}; fall back to the status code
async function readError(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { detail?: unknown };
    if (typeof body.detail === "string") return body.detail;
  } catch {
    // body wasn't JSON
  }
  return `Analyze failed (${response.status})`;
}