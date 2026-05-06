"use client";
import { useEffect, useState, useCallback, use } from "react";
import { api } from "@/lib/api";
import ActivityLog from "@/components/ActivityLog";
import EventInjector from "@/components/EventInjector";
import InstructionPanel from "@/components/InstructionPanel";
import RunControls from "@/components/RunControls";
import StatePanel from "@/components/StatePanel";
import StatusBadge from "@/components/StatusBadge";
import Link from "next/link";

const ACTIVE_STATUSES = ["running", "sleeping", "paused"];

interface RunData {
  run: {
    id: string;
    order_id: string;
    status: string;
    current_state: Record<string, string>;
    wake_at: string | null;
    extra_instructions: string[];
    final_summary: string | null;
    order_context: Record<string, unknown>;
    created_at: string;
    started_at: string;
    completed_at: string | null;
  };
  activities: Array<{
    id: string;
    type: string;
    event_type: string | null;
    action_type: string | null;
    content: string;
    payload: Record<string, unknown>;
    trigger_type: string | null;
    created_at: string;
  }>;
}

function fmt(d: string | null): string {
  if (!d) return "—";
  return new Date(d).toLocaleString();
}

export default function RunDetailPage({
  params,
}: {
  params: Promise<{ run_id: string }>;
}) {
  const resolvedParams = use(params);
  const [data, setData] = useState<RunData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchRun = useCallback(async () => {
    try {
      const result = await api.getRun(resolvedParams.run_id);
      setData(result);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load run");
    } finally {
      setLoading(false);
    }
  }, [resolvedParams.run_id]);

  useEffect(() => {
    fetchRun();
    const interval = setInterval(fetchRun, 3000);
    return () => clearInterval(interval);
  }, [fetchRun]);

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl px-6 py-8 lg:px-8">
        <div className="space-y-4">
          <div className="h-24 rounded-2xl shimmer border border-[var(--color-border)]" />
          <div className="flex gap-6">
            <div className="flex-1 h-[480px] rounded-2xl shimmer border border-[var(--color-border)]" />
            <div className="w-96 h-[480px] rounded-2xl shimmer border border-[var(--color-border)]" />
          </div>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-[var(--color-text-muted)] gap-4">
        <span className="text-5xl">❌</span>
        <p className="text-base">{error || "Run not found"}</p>
        <div className="flex gap-3">
          <button onClick={fetchRun} className="btn btn-ghost text-sm px-4 py-2">
            Retry
          </button>
          <Link href="/runs" className="btn btn-primary text-sm px-4 py-2">
            ← Back to Runs
          </Link>
        </div>
      </div>
    );
  }

  const { run, activities } = data;
  const isActive = ACTIVE_STATUSES.includes(run.status);

  return (
    <div className="mx-auto max-w-7xl px-6 pt-6 pb-20 lg:px-8 animate-fade-in">

      {/* ── Header ── */}
      <div className="mb-6 rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg-card)] px-5 py-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-4">
            <Link
              href="/runs"
              className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--color-bg-elevated)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-bg-secondary)] transition-all border border-[var(--color-border)] text-sm flex-shrink-0"
            >
              ←
            </Link>
            <div>
              <div className="flex items-center gap-3 flex-wrap">
                <h1 className="text-2xl font-bold text-[var(--color-text-primary)] leading-tight">
                  📦 {run.order_id}
                </h1>
                <StatusBadge status={run.status} />
              </div>
              <div className="flex items-center gap-4 mt-1 text-xs text-[var(--color-text-muted)] flex-wrap">
                <span className="font-mono bg-black/20 px-1.5 py-0.5 rounded border border-white/5">
                  {run.id.slice(0, 12)}…
                </span>
                <span>Started {fmt(run.started_at)}</span>
                {run.completed_at && <span>Ended {fmt(run.completed_at)}</span>}
                {run.wake_at && run.status === "sleeping" && (
                  <span className="text-amber-400">⏰ Wake {fmt(run.wake_at)}</span>
                )}
              </div>
            </div>
          </div>
          <RunControls run={run} onAction={fetchRun} />
        </div>
      </div>

      {/* ── Two-column layout ── */}
      <div className="flex flex-col lg:flex-row gap-6">

        {/* ── Left: State + Activity Log ── */}
        <div className="flex-1 min-w-0 space-y-4">
          <StatePanel state={run.current_state} wakeAt={run.wake_at} />
          <ActivityLog activities={activities} />

          {/* Final Summary */}
          {run.final_summary && (
            <div className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-5 animate-slide-in">
              <div className="flex items-center gap-2 mb-3">
                <span className="text-lg">🏁</span>
                <h3 className="font-semibold text-amber-300 text-sm">Final Summary</h3>
              </div>
              <pre className="whitespace-pre-wrap text-sm text-[var(--color-text-secondary)] leading-relaxed font-sans">
                {run.final_summary}
              </pre>
            </div>
          )}
        </div>

        {/* ── Right: Action Panels ── */}
        <div className="w-full lg:w-[360px] space-y-4 flex-shrink-0">
          <EventInjector runId={run.id} onEvent={fetchRun} disabled={!isActive} />
          <InstructionPanel runId={run.id} existing={run.extra_instructions} onAdd={fetchRun} disabled={!isActive} />

          {/* Order Context */}
          {run.order_context && Object.keys(run.order_context).length > 0 && (
            <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg-card)] overflow-hidden">
              <div className="flex items-center gap-2 px-5 py-3 border-b border-[var(--color-border)]">
                <span className="text-base">🧾</span>
                <h3 className="text-sm font-semibold text-[var(--color-text-secondary)]">Order Context</h3>
              </div>
              <div className="p-4">
                <pre className="text-xs text-[var(--color-text-muted)] bg-[var(--color-bg-secondary)] rounded-xl p-3 overflow-auto max-h-48 leading-relaxed font-mono">
                  {JSON.stringify(run.order_context, null, 2)}
                </pre>
              </div>
            </div>
          )}

          {/* Run Metadata */}
          <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg-card)] overflow-hidden">
            <div className="flex items-center gap-2 px-5 py-3 border-b border-[var(--color-border)]">
              <span className="text-base">ℹ️</span>
              <h3 className="text-sm font-semibold text-[var(--color-text-secondary)]">Run Info</h3>
            </div>
            <div className="p-4 space-y-2.5">
              {[
                { label: "Run ID", value: run.id, mono: true },
                { label: "Status", value: run.status },
                { label: "Activities", value: `${activities.length} entries` },
                { label: "Instructions", value: `${run.extra_instructions?.length ?? 0} added` },
              ].map(({ label, value, mono }) => (
                <div key={label} className="flex items-center justify-between text-xs">
                  <span className="text-[var(--color-text-muted)]">{label}</span>
                  <span className={`text-[var(--color-text-secondary)] font-medium ${mono ? "font-mono" : ""} max-w-[180px] truncate text-right`}>
                    {value}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
