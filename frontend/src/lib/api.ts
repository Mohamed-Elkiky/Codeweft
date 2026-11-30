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