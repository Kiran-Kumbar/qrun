// api.ts: every call the browser makes to the NestJS API, in one place.
// The browser never talks to Postgres, Redis or the worker directly. Only to this API.

export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4100";

export type CircuitName = "coin" | "bell" | "ghz";
export type JobStatus = "queued" | "running" | "done" | "failed";
export type Counts = Record<string, number>;

export interface Job {
  id: string;
  circuit: CircuitName;
  shots: number;
  status: JobStatus;
  result: Counts | null;
  error: string | null;
  created_at: string;
  started_at: string | null;
  finished_at: string | null;
}

// Live event pushed by the worker -> Redis -> API -> Socket.IO -> here.
export interface JobEvent {
  jobId: string;
  workspaceId: number;
  type: "status" | "log";
  status?: JobStatus;
  message?: string;
  result?: Counts;
  error?: string;
}

// Every request carries the workspace header. The API's guard checks it (tenant isolation).
async function call<T>(workspace: string, path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: { "content-type": "application/json", "x-workspace": workspace, ...init?.headers },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.message ?? `Request failed (${res.status})`);
  }
  return res.json();
}

export const api = {
  list: (ws: string) => call<Job[]>(ws, "/jobs"),
  get: (ws: string, id: string) => call<Job>(ws, `/jobs/${id}`),
  create: (ws: string, circuit: CircuitName, shots: number) =>
    call<Job & { position: number }>(ws, "/jobs", {
      method: "POST",
      body: JSON.stringify({ circuit, shots }),
    }),
};
