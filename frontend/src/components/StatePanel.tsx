"use client";
import { RiskBadge } from "@/components/StatusBadge";

interface StatePanelProps {
  state: Record<string, string>;
  wakeAt: string | null;
}

const STATE_FIELDS = [
  { key: "order_status", label: "Order Status", icon: "📦" },
  { key: "last_reasoning", label: "Agent Reasoning", icon: "🧠", mono: false, multiline: true },
  { key: "next_action_hint", label: "Next Action Hint", icon: "⚡" },
];

export default function StatePanel({ state, wakeAt }: StatePanelProps) {
  if (!state || Object.keys(state).length === 0) {
    return (
      <div className="card">
        <h3 className="text-sm font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider mb-3">
          Current State
        </h3>
        <p className="text-xs text-[var(--color-text-muted)] italic">
          Agent has not updated state yet…
        </p>
      </div>
    );
  }

  return (
    <div className="card space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider">
          Current State
        </h3>
        {state.risk_level && <RiskBadge level={state.risk_level} />}
      </div>

      {/* Wake time */}
      {wakeAt && (
        <div className="flex items-center gap-2 rounded-lg bg-purple-500/8 border border-purple-500/20 px-3 py-2">
          <span className="text-purple-400 text-sm">⏰</span>
          <div>
            <div className="text-xs font-medium text-purple-300">Next Wake-up</div>
            <div className="text-xs text-[var(--color-text-muted)]">{new Date(wakeAt).toLocaleString()}</div>
          </div>
        </div>
      )}

      {/* State fields */}
      <div className="space-y-3">
        {STATE_FIELDS.map(({ key, label, icon, multiline }) => {
          const val = state[key];
          if (!val) return null;
          return (
            <div key={key}>
              <div className="flex items-center gap-1.5 mb-1">
                <span className="text-sm leading-none">{icon}</span>
                <span className="text-xs font-medium text-[var(--color-text-muted)] uppercase tracking-wide">{label}</span>
              </div>
              {multiline ? (
                <p className="text-xs text-[var(--color-text-secondary)] leading-relaxed bg-[var(--color-bg-elevated)] rounded-lg px-3 py-2 border border-[var(--color-border)]">
                  {val}
                </p>
              ) : (
                <div className="text-sm font-medium text-[var(--color-text-primary)]">{val}</div>
              )}
            </div>
          );
        })}
      </div>

      {/* Actions taken counter */}
      {state.actions_taken_count !== undefined && (
        <div className="flex items-center justify-between border-t border-[var(--color-border)] pt-3">
          <span className="text-xs text-[var(--color-text-muted)]">Actions taken</span>
          <span className="chip bg-[var(--color-accent-dim)] border border-[var(--color-accent)]/20 text-[var(--color-accent)]">
            {state.actions_taken_count}
          </span>
        </div>
      )}

      {/* Remaining raw fields */}
      {Object.entries(state)
        .filter(([k]) => !["risk_level", "order_status", "last_reasoning", "next_action_hint", "actions_taken_count"].includes(k))
        .length > 0 && (
          <details className="group">
            <summary className="cursor-pointer text-xs text-[var(--color-text-muted)] hover:text-[var(--color-text-secondary)] transition-colors select-none">
              Raw state ▾
            </summary>
            <pre className="mt-2 text-xs text-[var(--color-text-muted)] bg-[var(--color-bg-secondary)] rounded-lg p-3 overflow-auto max-h-40 font-mono">
              {JSON.stringify(
                Object.fromEntries(
                  Object.entries(state).filter(([k]) =>
                    !["risk_level", "order_status", "last_reasoning", "last_action", "actions_taken_count"].includes(k)
                  )
                ),
                null, 2
              )}
            </pre>
          </details>
        )}
    </div>
  );
}
