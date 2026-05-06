const BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

async function req(path: string, options?: RequestInit) {
  const res = await fetch(`${BASE}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...options,
    cache: "no-store",
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`API error ${res.status}: ${body}`);
  }
  return res.json();
}

export const api = {
  // Supervisors
  getSupervisors: () => req("/api/supervisors"),
  createSupervisor: (data: Record<string, unknown>) =>
    req("/api/supervisors", { method: "POST", body: JSON.stringify(data) }),
  getSupervisor: (id: string) => req(`/api/supervisors/${id}`),
  deleteSupervisor: (id: string) => req(`/api/supervisors/${id}`, { method: "DELETE" }),

  // Runs
  getRuns: (status?: string) =>
    req(`/api/runs${status ? `?status=${status}` : ""}`),
  createRun: (data: Record<string, unknown>) =>
    req("/api/runs", { method: "POST", body: JSON.stringify(data) }),
  getRun: (id: string) => req(`/api/runs/${id}`),

  // Run actions
  injectEvent: (
    runId: string,
    event_type: string,
    payload?: Record<string, unknown>
  ) =>
    req(`/api/runs/${runId}/events`, {
      method: "POST",
      body: JSON.stringify({ event_type, payload: payload ?? {} }),
    }),
  addInstruction: (runId: string, instruction: string) =>
    req(`/api/runs/${runId}/instructions`, {
      method: "POST",
      body: JSON.stringify({ instruction }),
    }),
  pauseRun: (runId: string) =>
    req(`/api/runs/${runId}/pause`, { method: "POST" }),
  resumeRun: (runId: string) =>
    req(`/api/runs/${runId}/resume`, { method: "POST" }),
  terminateRun: (runId: string) =>
    req(`/api/runs/${runId}/terminate`, { method: "POST" }),
  interruptRun: (runId: string) =>
    req(`/api/runs/${runId}/interrupt`, { method: "POST" }),

  // Health
  health: () => req("/health"),
};
