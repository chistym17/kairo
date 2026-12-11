// Typed client for the kairo serve HTTP API.
//
// Auth is the HttpOnly cookie set by `GET /?token=…`. In dev, an explicit
// VITE_KAIRO_TOKEN can be used instead (sent as X-Kairo-Token; appended to the
// SSE URL because EventSource cannot set headers).

import type { Mode } from "./types";

export interface ApiHealth {
  ok: boolean;
  version: string;
  protocol: number;
  model: string;
  workspace: string;
}

export interface ApiMessage {
  role: "user" | "assistant" | string;
  content: string;
  ts: string;
}

export interface ApiPlan {
  objective: string;
  steps: { text: string; done: boolean }[];
}

export interface ApiApproval {
  id: string;
  kind: string;
  summary: string;
  reason: string;
  paths: string[];
  preview?: string | null;
}

export interface ApiChange {
  path: string;
  stats: string;
}

export interface ApiVerification {
  command: string;
  success: boolean;
  summary: string;
}

export interface ApiUsage {
  input_tokens: number;
  output_tokens: number;
  elapsed_ms: number;
}

export interface ApiSession {
  id: string;
  workspace: string;
  mode: Mode;
  edit_policy: string;
  model: string;
  running: boolean;
  pending_approval: ApiApproval | null;
  messages: ApiMessage[];
  plan: ApiPlan | null;
  changes: ApiChange[];
  verification: ApiVerification[];
  usage: ApiUsage;
  last_error?: string | null;
  last_seq: number;
  created_at: string;
  updated_at: string;
}

export interface ApiSessionSummary {
  id: string;
  title: string;
  workspace: string;
  created_at: string;
  updated_at: string;
  status: string;
  file_count: number;
  model: string;
}

export interface CreateSessionInput {
  workspace?: string;
  mode?: Mode;
  editPolicy?: string;
  model?: string;
  sessionId?: string;
}

export class KairoApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "KairoApiError";
  }
}

export const frontendMode: "mock" | "http" =
  import.meta.env.VITE_KAIRO_MODE === "mock" ? "mock" : "http";

const token = import.meta.env.VITE_KAIRO_TOKEN;

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body !== undefined) {
    headers.set("Content-Type", "application/json");
  }
  if (token) {
    headers.set("X-Kairo-Token", token);
  }

  const response = await fetch(path, {
    credentials: "same-origin",
    ...init,
    headers,
  });

  if (!response.ok) {
    let code = "http_error";
    let message = `${response.status} ${response.statusText}`;
    try {
      const body = (await response.json()) as {
        error?: { code?: string; message?: string };
      };
      if (body.error?.code) code = body.error.code;
      if (body.error?.message) message = body.error.message;
    } catch {
      // Non-JSON error body; keep the status text.
    }
    throw new KairoApiError(response.status, code, message);
  }

  if (response.status === 204) {
    return undefined as T;
  }
  return (await response.json()) as T;
}

export const kairoClient = {
  health(): Promise<ApiHealth> {
    return request<ApiHealth>("/api/health");
  },

  async createSession(input: CreateSessionInput): Promise<ApiSession> {
    const body: Record<string, string> = {};
    if (input.workspace) body.workspace = input.workspace;
    if (input.mode) body.mode = input.mode;
    if (input.editPolicy) body.edit_policy = input.editPolicy;
    if (input.model) body.model = input.model;
    if (input.sessionId) body.session_id = input.sessionId;

    const response = await request<{ session: ApiSession }>("/api/sessions", {
      method: "POST",
      body: JSON.stringify(body),
    });
    return response.session;
  },

  getSession(id: string): Promise<ApiSession> {
    return request<ApiSession>(`/api/sessions/${encodeURIComponent(id)}`);
  },

  listSessions(workspace?: string): Promise<ApiSessionSummary[]> {
    const query = workspace
      ? `?workspace=${encodeURIComponent(workspace)}`
      : "";
    return request<{ sessions: ApiSessionSummary[] }>(
      `/api/sessions${query}`,
    ).then((response) => response.sessions);
  },

  async send(id: string, content: string): Promise<void> {
    await request(`/api/sessions/${encodeURIComponent(id)}/messages`, {
      method: "POST",
      body: JSON.stringify({ content }),
    });
  },

  async setMode(id: string, mode: Mode): Promise<void> {
    await request(`/api/sessions/${encodeURIComponent(id)}/mode`, {
      method: "POST",
      body: JSON.stringify({ mode }),
    });
  },

  async stop(id: string): Promise<void> {
    await request(`/api/sessions/${encodeURIComponent(id)}/stop`, {
      method: "POST",
    });
  },

  async decide(
    id: string,
    approvalId: string,
    decision: "once" | "task" | "reject",
  ): Promise<void> {
    await request(
      `/api/sessions/${encodeURIComponent(id)}/approvals/${encodeURIComponent(approvalId)}`,
      {
        method: "POST",
        body: JSON.stringify({ decision }),
      },
    );
  },

  changes(id: string): Promise<ApiChange[]> {
    return request<{ changes: ApiChange[] }>(
      `/api/sessions/${encodeURIComponent(id)}/changes`,
    ).then((response) => response.changes);
  },

  diff(id: string, path: string): Promise<string> {
    return request<{ path: string; diff: string }>(
      `/api/sessions/${encodeURIComponent(id)}/diff?path=${encodeURIComponent(path)}`,
    ).then((response) => response.diff);
  },

  async shutdown(id: string): Promise<void> {
    await request(`/api/sessions/${encodeURIComponent(id)}/shutdown`, {
      method: "POST",
    });
  },
};

/** SSE URL for a session. `since` replays buffered events. */
export function eventsUrl(id: string, since: number): string {
  const params = new URLSearchParams({ since: String(since) });
  if (token) {
    params.set("token", token);
  }
  return `/api/sessions/${encodeURIComponent(id)}/events?${params.toString()}`;
}

export function errorMessage(error: unknown): string {
  if (error instanceof KairoApiError) return error.message;
  if (error instanceof Error) return error.message;
  return String(error);
}
