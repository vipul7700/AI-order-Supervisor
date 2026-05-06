"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import Link from "next/link";
import CreateRunModal from "@/components/CreateRunModal";
import StatusBadge, { RiskBadge } from "@/components/StatusBadge";

interface Run {
  id: string;
  order_id: string;
  status: string;
  created_at: string;
  started_at: string;
  current_state: Record<string, string>;
  wake_at: string | null;
}

const STATUS_META: Record<string, { dot: string; bar: string }> = {
  running:    { dot: "bg-blue-400 animate-pulse-dot", bar: "bg-blue-500/30" },
  sleeping:   { dot: "bg-purple-400", bar: "bg-purple-500/30" },
  paused:     { dot: "bg-amber-400", bar: "bg-amber-500/30" },
  completed:  { dot: "bg-emerald-400", bar: "bg-emerald-500/30" },
  terminated: { dot: "bg-red-400", bar: "bg-red-500/30" },
};

function timeAgo(date: string): string {
  const diff = Date.now() - new Date(date).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

export default function RunsPage() {
  const [runs, setRuns] = useState<Run[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<string>("");
  const [showCreate, setShowCreate] = useState(false);

  const fetchRuns = () => {
    setError(null);
    api
      .getRuns(filter || undefined)
      .then(setRuns)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchRuns();
  }, [filter]);

  const statusFilters = [
    { label: "All", value: "" },
    { label: "Running", value: "running" },
    { label: "Sleeping", value: "sleeping" },
    { label: "Paused", value: "paused" },
    { label: "Completed", value: "completed" },
    { label: "Terminated", value: "terminated" },
  ];

  return (
    <div className="mx-auto max-w-7xl px-6 pt-6 pb-20 lg:px-8 animate-fade-in">

      {/* ── Header ── */}
      <div className="flex items-center justify-between mb-12">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Order Runs</h1>
          <p className="text-sm text-[var(--color-text-secondary)] mt-1">
            Active and historical AI supervision runs
          </p>
        </div>
        <button
          onClick={() => setShowCreate(true)}
          className="btn btn-primary px-5 py-2.5 text-sm"
          id="runs-new-run-btn"
        >
          + New Run
        </button>
      </div>

      {/* ── Filter Tabs ── */}
      <div className="flex gap-2 mb-10 flex-wrap">
        {statusFilters.map((f) => (
          <button
            key={f.value}
            onClick={() => {
              setFilter(f.value);
              setLoading(true);
            }}
            className={`rounded-lg px-4 py-2 text-sm font-semibold transition-all border ${
              filter === f.value
                ? "bg-[var(--color-accent)] text-white border-[var(--color-accent)] shadow-md"
                : "bg-[var(--color-bg-card)] text-[var(--color-text-secondary)] border-[var(--color-border)] hover:bg-[var(--color-bg-card-hover)] hover:border-[var(--color-border-light)]"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* ── Error State ── */}
      {error && (
        <div className="rounded-2xl border border-red-500/30 bg-red-500/5 p-5 mb-6 flex items-center gap-4">
          <span className="text-2xl">⚠️</span>
          <div className="flex-1">
            <p className="text-sm text-red-400 font-medium">{error}</p>
          </div>
          <button onClick={fetchRuns} className="text-xs font-semibold text-[var(--color-accent)] hover:underline">
            Retry
          </button>
        </div>
      )}

      {/* ── Runs List ── */}
      {loading ? (
        <div className="flex flex-col gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 rounded-2xl shimmer border border-[var(--color-border)]" />
          ))}
        </div>
      ) : runs.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--color-border)] bg-[var(--color-bg-elevated)]/30 py-20 text-center">
          <div className="text-5xl mb-4 opacity-40">📭</div>
          <p className="text-base text-[var(--color-text-muted)]">
            {filter ? `No ${filter} runs found.` : "No runs yet. Create your first one!"}
          </p>
          {!filter && (
            <button onClick={() => setShowCreate(true)} className="mt-5 btn btn-primary text-sm px-5 py-2">
              Create First Run
            </button>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-6 animate-slide-in">
          {runs.map((run, i) => {
            const meta = STATUS_META[run.status] ?? { dot: "bg-gray-400", bar: "bg-gray-500/20" };
            return (
              <Link
                key={run.id}
                href={`/runs/${run.id}`}
                className="block rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg-card)] hover:border-[var(--color-accent)]/35 hover:bg-[var(--color-bg-card-hover)] transition-all duration-200 group overflow-hidden"
                style={{ animationDelay: `${i * 30}ms` }}
              >
                {/* Status bar at top */}
                <div className={`h-0.5 w-full ${meta.bar}`} />

                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between p-6 sm:px-8 sm:py-6 gap-4">
                  <div className="flex items-center gap-5">
                    {/* Status dot + icon */}
                    <div className="relative flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--color-bg-elevated)] border border-[var(--color-border-light)] text-2xl group-hover:scale-105 transition-transform duration-200 flex-shrink-0">
                      📦
                      <span className={`absolute -top-1 -right-1 h-3.5 w-3.5 rounded-full border-2 border-[var(--color-bg-card)] ${meta.dot}`} />
                    </div>

                    <div>
                      <div className="text-xl font-bold text-[var(--color-text-primary)] group-hover:text-[var(--color-accent)] transition-colors leading-tight">
                        {run.order_id}
                      </div>
                      <div className="flex items-center gap-4 mt-1.5 flex-wrap">
                        <span className="font-mono text-xs text-[var(--color-text-muted)] bg-black/20 px-2 py-1 rounded-md">
                          {run.id.slice(0, 8)}
                        </span>
                        {run.started_at && (
                          <span className="text-xs text-[var(--color-text-muted)]">
                            Started {timeAgo(run.started_at)}
                          </span>
                        )}
                        {run.wake_at && run.status === "sleeping" && (
                          <span className="text-xs text-amber-400 font-medium">
                            ⏰ Wake {new Date(run.wake_at).toLocaleTimeString()}
                          </span>
                        )}
                        {run.current_state?.order_status && (
                          <span className="text-xs text-[var(--color-text-muted)] italic">
                            {run.current_state.order_status}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-4 flex-shrink-0 w-full sm:w-auto mt-2 sm:mt-0 justify-end">
                    {run.current_state?.risk_level && (
                      <RiskBadge level={run.current_state.risk_level} />
                    )}
                    <StatusBadge status={run.status} />
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--color-bg-elevated)] text-[var(--color-text-muted)] border border-[var(--color-border)] group-hover:bg-[var(--color-accent)] group-hover:border-[var(--color-accent)] group-hover:text-white transition-all text-base">
                      →
                    </span>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}

      {showCreate && (
        <CreateRunModal
          onClose={() => setShowCreate(false)}
          onCreated={() => {
            setShowCreate(false);
            fetchRuns();
          }}
        />
      )}
    </div>
  );
}
