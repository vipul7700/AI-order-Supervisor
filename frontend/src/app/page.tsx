"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import Link from "next/link";
import StatusBadge from "@/components/StatusBadge";

interface Run {
  id: string;
  order_id: string;
  status: string;
  created_at: string;
  started_at: string;
  current_state: Record<string, string>;
  wake_at: string | null;
}

interface Stats {
  total: number;
  running: number;
  sleeping: number;
  paused: number;
  completed: number;
  terminated: number;
}

function calcStats(runs: Run[]): Stats {
  return {
    total: runs.length,
    running: runs.filter((r) => r.status === "running").length,
    sleeping: runs.filter((r) => r.status === "sleeping").length,
    paused: runs.filter((r) => r.status === "paused").length,
    completed: runs.filter((r) => r.status === "completed").length,
    terminated: runs.filter((r) => r.status === "terminated").length,
  };
}

const STAT_CARDS = [
  {
    key: "running",
    label: "Running",
    icon: "▸",
    emoji: "🟢",
    color: "text-blue-400",
    border: "border-blue-500/25",
    bg: "bg-blue-500/8",
    dot: "bg-blue-400",
  },
  {
    key: "sleeping",
    label: "Sleeping",
    icon: "◐",
    emoji: "🌙",
    color: "text-purple-400",
    border: "border-purple-500/25",
    bg: "bg-purple-500/8",
    dot: "bg-purple-400",
  },
  {
    key: "paused",
    label: "Paused",
    icon: "⏸",
    emoji: "⏸",
    color: "text-amber-400",
    border: "border-amber-500/25",
    bg: "bg-amber-500/8",
    dot: "bg-amber-400",
  },
  {
    key: "completed",
    label: "Completed",
    icon: "✓",
    emoji: "✅",
    color: "text-emerald-400",
    border: "border-emerald-500/25",
    bg: "bg-emerald-500/8",
    dot: "bg-emerald-400",
  },
];

const QUICK_ACTIONS = [
  { href: "/runs", label: "Start New Run", desc: "Launch a new order supervisor", icon: "▸", color: "text-blue-400 bg-blue-500/10 border-blue-500/20" },
  { href: "/supervisors", label: "Manage Templates", desc: "Edit supervisor configurations", icon: "⚙", color: "text-purple-400 bg-purple-500/10 border-purple-500/20" },
  { href: "/runs?status=sleeping", label: "Sleeping Runs", desc: "Check agents awaiting events", icon: "◐", color: "text-amber-400 bg-amber-500/10 border-amber-500/20" },
];

function timeAgo(date: string): string {
  const diff = Date.now() - new Date(date).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

export default function DashboardPage() {
  const [runs, setRuns] = useState<Run[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [health, setHealth] = useState<"healthy" | "unhealthy" | "loading">("loading");

  const fetchAll = () => {
    Promise.all([api.getRuns(), api.health()])
      .then(([r, h]) => {
        setRuns(r);
        setHealth(h.status === "healthy" ? "healthy" : "unhealthy");
        setError(null);
      })
      .catch((e) => {
        setError(e.message);
        setHealth("unhealthy");
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchAll();
    const id = setInterval(fetchAll, 5000);
    return () => clearInterval(id);
  }, []);

  const stats = calcStats(runs);
  const recent = runs.slice(0, 5);
  const activeRuns = runs.filter((r) => ["running", "sleeping", "paused"].includes(r.status));

  return (
    <div className="mx-auto max-w-7xl px-6 pt-6 pb-20 lg:px-8 animate-fade-in">

      {/* ── Page Header ── */}
      <div className="text-center mb-14 flex flex-col items-center justify-center">
        <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight">
          Order Intelligence <span className="gradient-text">Dashboard</span>
        </h1>
        <p className="mt-3 text-[var(--color-text-secondary)] text-base">
          AI supervisors monitoring your orders in real-time.
        </p>
      </div>

      {/* ── Error Banner ── */}
      {error && (
        <div className="mb-6 rounded-xl border border-red-500/30 bg-red-500/5 px-5 py-3.5 flex items-center justify-between animate-slide-up">
          <span className="text-sm text-red-400 font-medium">⚠ {error}</span>
          <button onClick={fetchAll} className="text-xs px-3 py-1.5 rounded-lg bg-red-500/10 text-red-400 hover:bg-red-500/20 font-semibold transition-colors">
            Retry
          </button>
        </div>
      )}

      {/* ── Stats Row ── */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 mb-10">
        {loading
          ? Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-28 rounded-2xl shimmer border border-[var(--color-border)]" />
            ))
          : STAT_CARDS.map(({ key, label, icon, color, border, bg, dot }, i) => (
              <div
                key={key}
                className={`rounded-2xl border ${border} ${bg} p-5 animate-slide-up hover:-translate-y-0.5 transition-all duration-200 cursor-default`}
                style={{ animationDelay: `${i * 50}ms` }}
              >
                <div className="flex items-center justify-between mb-3">
                  <span className={`flex items-center justify-center h-8 w-8 rounded-xl text-sm font-bold ${color} bg-black/20 border border-white/5`}>
                    {icon}
                  </span>
                  <span className={`h-2 w-2 rounded-full ${dot}`} />
                </div>
                <div className={`text-3xl font-black ${color} tabular-nums`}>
                  {stats[key as keyof Stats]}
                </div>
                <div className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mt-1">
                  {label}
                </div>
              </div>
            ))}
      </div>

      {/* ── Activity Banner ── */}
      {!loading && (
        <div className="mb-12 rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg-card)] px-8 py-6 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--color-accent)]/10 border border-[var(--color-accent)]/20 text-[var(--color-accent)] text-lg">
              📊
            </div>
            <div>
              <span className="text-2xl font-black text-[var(--color-text-primary)] tabular-nums">{stats.total}</span>
              <span className="text-sm text-[var(--color-text-muted)] ml-2 font-medium">total runs tracked</span>
            </div>
          </div>
          <div className="flex items-center gap-5">
            <div className="text-right hidden sm:block">
              <div className="text-xs text-[var(--color-text-muted)] uppercase tracking-wide">Active</div>
              <div className="text-lg font-bold text-[var(--color-accent)] tabular-nums">{activeRuns.length}</div>
            </div>
            <div className="text-right hidden sm:block">
              <div className="text-xs text-[var(--color-text-muted)] uppercase tracking-wide">Terminated</div>
              <div className="text-lg font-bold text-red-400 tabular-nums">{stats.terminated}</div>
            </div>
            {activeRuns.length > 0 && (
              <span className="inline-flex items-center gap-1.5 bg-blue-500/10 border border-blue-500/20 text-blue-400 text-xs font-bold px-3 py-1.5 rounded-full">
                <span className="h-1.5 w-1.5 rounded-full bg-blue-400 animate-pulse-dot" />
                {activeRuns.length} live
              </span>
            )}
          </div>
        </div>
      )}

      {/* ── Two-column content ── */}
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-3">

        {/* Recent Runs — 2/3 width */}
        <div className="lg:col-span-2 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider">Recent Runs</h2>
            <Link href="/runs" className="text-xs text-[var(--color-accent)] hover:text-[var(--color-accent-hover)] font-semibold transition-colors">
              View all →
            </Link>
          </div>

          {loading ? (
            <div className="flex flex-col gap-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-20 rounded-2xl shimmer border border-[var(--color-border)]" />
              ))}
            </div>
          ) : recent.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[var(--color-border)] bg-[var(--color-bg-elevated)]/30 py-16 text-center">
              <div className="text-4xl mb-3 opacity-40">📭</div>
              <p className="text-sm text-[var(--color-text-muted)]">No runs yet</p>
              <Link href="/runs" className="mt-4 inline-block btn btn-primary text-sm px-5 py-2">
                Create First Run
              </Link>
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              {recent.map((run, i) => (
                <Link
                  key={run.id}
                  href={`/runs/${run.id}`}
                  className="flex items-center justify-between rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg-card)] px-5 py-4 hover:border-[var(--color-accent)]/35 hover:bg-[var(--color-bg-card-hover)] transition-all duration-200 group animate-slide-up"
                  style={{ animationDelay: `${i * 35}ms` }}
                  id={`dashboard-run-${run.id.slice(0, 8)}`}
                >
                  <div className="flex items-center gap-4">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--color-bg-elevated)] border border-[var(--color-border-light)] text-lg group-hover:scale-105 transition-transform duration-200">
                      📦
                    </div>
                    <div>
                      <div className="text-base font-bold text-[var(--color-text-primary)] group-hover:text-[var(--color-accent)] transition-colors leading-tight">
                        {run.order_id}
                      </div>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span className="font-mono text-xs text-[var(--color-text-muted)]">{run.id.slice(0, 8)}</span>
                        {run.started_at && (
                          <span className="text-xs text-[var(--color-text-muted)]">· {timeAgo(run.started_at)}</span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <StatusBadge status={run.status} />
                    <span className="text-[var(--color-text-muted)] group-hover:text-[var(--color-accent)] transition-colors text-lg">→</span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>

        {/* Right sidebar — 1/3 width */}
        <div className="flex flex-col gap-8">

          {/* Quick Actions */}
          <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg-card)] p-5">
            <h2 className="text-xs font-semibold text-[var(--color-text-muted)] uppercase tracking-wider mb-4">Quick Actions</h2>
            <div className="flex flex-col gap-2">
              {QUICK_ACTIONS.map(({ href, label, desc, icon, color }) => (
                <Link
                  key={href}
                  href={href}
                  className="flex items-center gap-3 w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-elevated)] px-4 py-3 hover:border-[var(--color-border-light)] hover:bg-[var(--color-bg-secondary)] transition-all group"
                >
                  <span className={`flex h-8 w-8 items-center justify-center rounded-lg text-sm font-bold border ${color} flex-shrink-0`}>
                    {icon}
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[var(--color-text-primary)] group-hover:text-[var(--color-accent)] transition-colors">{label}</div>
                    <div className="text-xs text-[var(--color-text-muted)] truncate">{desc}</div>
                  </div>
                </Link>
              ))}
            </div>
          </div>

          {/* System Status */}
          <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg-card)] p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xs font-semibold text-[var(--color-text-muted)] uppercase tracking-wider">System Status</h2>
              <span className={`text-xs font-bold px-2.5 py-1 rounded-full border ${health === "healthy" ? "text-emerald-400 bg-emerald-500/10 border-emerald-500/20" : "text-red-400 bg-red-500/10 border-red-500/20"}`}>
                {health === "loading" ? "…" : health === "healthy" ? "All Systems Go" : "Degraded"}
              </span>
            </div>
            <div className="flex flex-col gap-3">
              {[
                { label: "API Server", icon: "🔌" },
                { label: "Agent Runtime", icon: "🤖" },
                { label: "Scheduler", icon: "⏱" },
                { label: "Database", icon: "🗄" },
              ].map(({ label, icon }) => (
                <div key={label} className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <span className="text-base">{icon}</span>
                    <span className="text-sm text-[var(--color-text-secondary)]">{label}</span>
                  </div>
                  <span className={`flex items-center gap-1.5 text-xs font-semibold ${health === "healthy" ? "text-emerald-400" : "text-red-400"}`}>
                    <span className={`h-1.5 w-1.5 rounded-full ${health === "healthy" ? "bg-emerald-400" : "bg-red-400"}`} />
                    {health === "healthy" ? "OK" : "Down"}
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
