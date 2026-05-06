"use client";
import { useState } from "react";

interface Activity {
  id: string;
  type: string;
  event_type: string | null;
  action_type: string | null;
  content: string;
  payload: Record<string, unknown>;
  trigger_type: string | null;
  created_at: string;
}

const TYPE_CONFIG: Record<string, { icon: string; color: string; bg: string }> = {
  event: {
    icon: "◈",
    color: "text-blue-300",
    bg: "bg-blue-500/10 border-blue-500/25",
  },
  action: {
    icon: "⚡",
    color: "text-amber-300",
    bg: "bg-amber-500/10 border-amber-500/25",
  },
  trigger: {
    icon: "▸",
    color: "text-purple-300",
    bg: "bg-purple-500/10 border-purple-500/25",
  },
  wake: {
    icon: "☀",
    color: "text-purple-300",
    bg: "bg-purple-500/10 border-purple-500/25",
  },
  sleep: {
    icon: "◐",
    color: "text-indigo-300",
    bg: "bg-indigo-500/10 border-indigo-500/25",
  },
  reasoning: {
    icon: "🧠",
    color: "text-cyan-300",
    bg: "bg-cyan-500/10 border-cyan-500/25",
  },
  instruction: {
    icon: "📋",
    color: "text-teal-300",
    bg: "bg-teal-500/10 border-teal-500/25",
  },
  final_output: {
    icon: "🏁",
    color: "text-emerald-300",
    bg: "bg-emerald-500/10 border-emerald-500/25",
  },
  system: {
    icon: "◎",
    color: "text-gray-400",
    bg: "bg-gray-500/10 border-gray-500/20",
  },
  error: {
    icon: "✗",
    color: "text-red-300",
    bg: "bg-red-500/10 border-red-500/25",
  },
  summary: {
    icon: "∑",
    color: "text-emerald-300",
    bg: "bg-emerald-500/10 border-emerald-500/25",
  },
  classifier: {
    icon: "◇",
    color: "text-cyan-300",
    bg: "bg-cyan-500/10 border-cyan-500/25",
  },
};

const TYPE_LABEL: Record<string, string> = {
  wake: "Agent Woke Up",
  sleep: "Agent Sleeping",
  reasoning: "Reasoning",
  instruction: "Instruction Added",
  final_output: "Final Output",
  system: "System",
  event: "Event",
  action: "Action",
  trigger: "Trigger",
  error: "Error",
  summary: "Summary",
  classifier: "Classifier",
};

function getLabel(activity: Activity): string {
  if (activity.action_type) {
    return activity.action_type
      .split("_")
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(" ");
  }
  if (activity.event_type) {
    return activity.event_type
      .split("_")
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(" ");
  }
  if (activity.trigger_type) {
    return `Trigger: ${activity.trigger_type.charAt(0).toUpperCase() + activity.trigger_type.slice(1)}`;
  }
  return TYPE_LABEL[activity.type] ?? activity.type;
}

function relativeTime(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const s = Math.floor(diff / 1000);
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return new Date(dateStr).toLocaleDateString();
}

interface ActivityLogProps {
  activities: Activity[];
}

export default function ActivityLog({ activities }: ActivityLogProps) {
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  const toggle = (id: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const hasPayload = (a: Activity) =>
    a.payload && Object.keys(a.payload).length > 0;

  return (
    <div className="card space-y-1">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider">
          Activity Log
        </h3>
        <span className="chip bg-[var(--color-bg-elevated)] border border-[var(--color-border)] text-[var(--color-text-muted)]">
          {activities.length} entries
        </span>
      </div>

      {activities.length === 0 ? (
        <p className="text-xs text-[var(--color-text-muted)] italic py-4 text-center">
          No activity yet — waiting for agent…
        </p>
      ) : (
        <div className="relative space-y-1 max-h-[480px] overflow-y-auto pr-1" id="activity-log-container">
          {/* Timeline line */}
          <div className="absolute left-[19px] top-0 bottom-0 w-px bg-[var(--color-border)] z-0" />

          {activities.map((activity, i) => {
            const cfg = TYPE_CONFIG[activity.type] ?? TYPE_CONFIG.system;
            const isExpanded = expanded.has(activity.id);
            const label = getLabel(activity);

            return (
              <div
                key={activity.id}
                className="relative flex gap-3 animate-slide-up"
                style={{ animationDelay: `${Math.min(i * 30, 300)}ms` }}
              >
                {/* Icon dot */}
                <div className={`relative z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border text-xs font-bold ${cfg.bg} ${cfg.color}`}>
                  {cfg.icon}
                </div>

                {/* Content */}
                <div className="flex-1 min-w-0 pb-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`text-xs font-semibold capitalize ${cfg.color}`}>{label}</span>
                    <span className="text-[10px] text-[var(--color-text-muted)]">{relativeTime(activity.created_at)}</span>
                    {hasPayload(activity) && (
                      <button
                        onClick={() => toggle(activity.id)}
                        className="text-[10px] text-[var(--color-accent)] hover:text-[var(--color-accent-hover)] transition-colors"
                      >
                        {isExpanded ? "▴ hide" : "▾ details"}
                      </button>
                    )}
                  </div>

                  {activity.content && (
                    <p className="text-xs text-[var(--color-text-secondary)] mt-0.5 leading-relaxed line-clamp-2">
                      {activity.content}
                    </p>
                  )}

                  {isExpanded && hasPayload(activity) && (
                    <pre className="mt-1.5 text-[10px] text-[var(--color-text-muted)] bg-[var(--color-bg-secondary)] rounded-lg p-2.5 overflow-auto max-h-32 font-mono border border-[var(--color-border)] animate-slide-up">
                      {JSON.stringify(activity.payload, null, 2)}
                    </pre>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
