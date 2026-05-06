"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";

interface Supervisor {
  id: string;
  name: string;
  base_instruction: string;
  available_actions: string[];
  default_wake_interval_minutes: number;
  max_age_hours: number;
  aggression_level: string;
  created_at: string;
}

const AGG_CONFIG: Record<string, { label: string; color: string; border: string; bg: string; dot: string }> = {
  low:    { label: "Low",    color: "text-emerald-400", border: "border-emerald-500/25", bg: "bg-emerald-500/10", dot: "bg-emerald-400" },
  medium: { label: "Medium", color: "text-amber-400",   border: "border-amber-500/25",   bg: "bg-amber-500/10",   dot: "bg-amber-400" },
  high:   { label: "High",   color: "text-red-400",     border: "border-red-500/25",     bg: "bg-red-500/10",     dot: "bg-red-400" },
};

const ACTION_ICONS: Record<string, string> = {
  message_fulfillment_team: "📦",
  message_payments_team: "💳",
  message_logistics_team: "🚚",
  message_customer: "👤",
  create_internal_note: "📝",
};

export default function SupervisorsPage() {
  const [supervisors, setSupervisors] = useState<Supervisor[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [form, setForm] = useState({
    name: "",
    base_instruction: "",
    aggression_level: "medium",
    default_wake_interval_minutes: 60,
    max_age_hours: 168,
  });
  const [creating, setCreating] = useState(false);

  const fetchSupervisors = () => {
    api
      .getSupervisors()
      .then(setSupervisors)
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchSupervisors();
  }, []);

  const handleCreate = async () => {
    if (!form.name.trim() || !form.base_instruction.trim()) return;
    setCreating(true);
    try {
      await api.createSupervisor({
        ...form,
        available_actions: [
          "message_fulfillment_team",
          "message_payments_team",
          "message_logistics_team",
          "message_customer",
          "create_internal_note",
        ],
        model_config_data: {},
      });
      setShowCreate(false);
      setForm({ name: "", base_instruction: "", aggression_level: "medium", default_wake_interval_minutes: 60, max_age_hours: 168 });
      fetchSupervisors();
    } catch {
      alert("Failed to create supervisor");
    }
    setCreating(false);
  };

  return (
    <div className="mx-auto max-w-7xl px-6 pt-6 pb-20 lg:px-8 animate-fade-in">

      {/* ── Header ── */}
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Supervisors</h1>
          <p className="text-sm text-[var(--color-text-secondary)] mt-1">
            Agent behavior templates and rule configurations
          </p>
        </div>
        {!showCreate && (
          <button
            onClick={() => setShowCreate(true)}
            className="btn btn-primary px-5 py-2.5 text-sm"
            id="supervisors-create-btn"
          >
            + Create Template
          </button>
        )}
      </div>

      {/* ── Create Form ── */}
      {showCreate && (
        <div className="mb-8 animate-slide-in rounded-2xl border border-[var(--color-accent)]/30 bg-[var(--color-bg-card)] shadow-xl overflow-hidden">
          <div className="border-b border-[var(--color-border)] px-6 py-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-[var(--color-text-primary)]">Create Supervisor Template</h2>
              <p className="text-xs text-[var(--color-text-muted)] mt-0.5">Define how the AI agent should behave for matching orders</p>
            </div>
            <button
              onClick={() => setShowCreate(false)}
              className="text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] transition-colors text-lg leading-none"
            >
              ✕
            </button>
          </div>
          <div className="p-6 space-y-5">
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-[var(--color-text-muted)] uppercase tracking-wide mb-1.5">
                  Template Name *
                </label>
                <input
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g. VIP Order Supervisor"
                  className="input-base"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--color-text-muted)] uppercase tracking-wide mb-1.5">
                  Aggression Level
                </label>
                <select
                  value={form.aggression_level}
                  onChange={(e) => setForm({ ...form, aggression_level: e.target.value })}
                  className="input-base"
                >
                  <option value="low">Low — conservative, minimal escalations</option>
                  <option value="medium">Medium — balanced approach</option>
                  <option value="high">High — aggressive, escalate quickly</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--color-text-muted)] uppercase tracking-wide mb-1.5">
                Base Instruction *
              </label>
              <textarea
                value={form.base_instruction}
                onChange={(e) => setForm({ ...form, base_instruction: e.target.value })}
                rows={3}
                placeholder="Describe how this supervisor should monitor and respond to order events..."
                className="input-base resize-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-5">
              <div>
                <label className="block text-xs font-semibold text-[var(--color-text-muted)] uppercase tracking-wide mb-1.5">
                  Wake Interval (minutes)
                </label>
                <input
                  type="number"
                  value={form.default_wake_interval_minutes || ""}
                  onChange={(e) => setForm({ ...form, default_wake_interval_minutes: parseInt(e.target.value) || 0 })}
                  className="input-base"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--color-text-muted)] uppercase tracking-wide mb-1.5">
                  Max Age (hours)
                </label>
                <input
                  type="number"
                  value={form.max_age_hours || ""}
                  onChange={(e) => setForm({ ...form, max_age_hours: parseInt(e.target.value) || 0 })}
                  className="input-base"
                />
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-1">
              <button
                onClick={() => setShowCreate(false)}
                className="btn btn-ghost px-4 py-2 text-sm"
              >
                Cancel
              </button>
              <button
                onClick={handleCreate}
                disabled={creating || !form.name.trim() || !form.base_instruction.trim()}
                className="btn btn-primary px-5 py-2 text-sm"
              >
                {creating ? "Creating…" : "Create Supervisor"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Supervisors Grid ── */}
      {loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-52 rounded-2xl shimmer border border-[var(--color-border)]" />
          ))}
        </div>
      ) : supervisors.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--color-border)] bg-[var(--color-bg-elevated)]/30 py-20 text-center">
          <div className="text-5xl mb-4 opacity-40">🤖</div>
          <p className="text-base text-[var(--color-text-muted)]">No templates found.</p>
          <button onClick={() => setShowCreate(true)} className="mt-5 btn btn-primary text-sm px-5 py-2">
            Create First Template
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {supervisors.map((sup, i) => {
            const agg = AGG_CONFIG[sup.aggression_level] ?? AGG_CONFIG.medium;
            const isExpanded = expanded === sup.id;
            return (
              <div
                key={sup.id}
                className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg-card)] overflow-hidden hover:border-[var(--color-border-light)] transition-all duration-200 animate-slide-up"
                style={{ animationDelay: `${i * 40}ms` }}
              >
                {/* Card Header */}
                <div className="px-5 py-4 flex items-start justify-between gap-4">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--color-bg-elevated)] border border-[var(--color-border-light)] text-xl flex-shrink-0">
                      🤖
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-base font-bold text-[var(--color-text-primary)] leading-tight truncate">
                        {sup.name}
                      </h3>
                      <p className="text-xs text-[var(--color-text-muted)] mt-0.5 line-clamp-2">
                        {sup.base_instruction}
                      </p>
                    </div>
                  </div>
                  <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold border ${agg.color} ${agg.border} ${agg.bg} flex-shrink-0`}>
                    <span className={`h-1.5 w-1.5 rounded-full ${agg.dot}`} />
                    {agg.label}
                  </span>
                </div>

                {/* Stats Row */}
                <div className="border-t border-[var(--color-border)] grid grid-cols-3 divide-x divide-[var(--color-border)]">
                  <div className="px-4 py-3 text-center">
                    <div className="text-sm font-bold text-[var(--color-text-primary)]">{sup.default_wake_interval_minutes}m</div>
                    <div className="text-xs text-[var(--color-text-muted)] mt-0.5">Wake interval</div>
                  </div>
                  <div className="px-4 py-3 text-center">
                    <div className="text-sm font-bold text-[var(--color-text-primary)]">{sup.max_age_hours}h</div>
                    <div className="text-xs text-[var(--color-text-muted)] mt-0.5">Max age</div>
                  </div>
                  <div className="px-4 py-3 text-center">
                    <div className="text-sm font-bold text-[var(--color-text-primary)]">{sup.available_actions?.length ?? 0}</div>
                    <div className="text-xs text-[var(--color-text-muted)] mt-0.5">Actions</div>
                  </div>
                </div>

                {/* Expandable section */}
                <div className="border-t border-[var(--color-border)] px-5 py-3 flex items-center justify-between">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {(sup.available_actions ?? []).slice(0, 3).map((action) => (
                      <span key={action} className="inline-flex items-center gap-1 text-xs text-[var(--color-text-muted)] bg-[var(--color-bg-elevated)] border border-[var(--color-border)] rounded-md px-2 py-0.5">
                        {ACTION_ICONS[action] ?? "⚡"} {action.replace(/_/g, " ").replace(/^message /, "")}
                      </span>
                    ))}
                    {(sup.available_actions?.length ?? 0) > 3 && (
                      <span className="text-xs text-[var(--color-text-muted)]">+{sup.available_actions.length - 3} more</span>
                    )}
                  </div>
                  <div className="flex items-center gap-3 ml-2 flex-shrink-0">
                    <button
                      onClick={async () => {
                        if (confirm("Are you sure you want to delete this template?")) {
                          try {
                            await api.deleteSupervisor(sup.id);
                            fetchSupervisors();
                          } catch {
                            alert("Failed to delete supervisor");
                          }
                        }
                      }}
                      className="text-xs text-red-400 hover:text-red-300 transition-colors"
                    >
                      Delete
                    </button>
                    <button
                      onClick={() => setExpanded(isExpanded ? null : sup.id)}
                      className="text-xs text-[var(--color-text-muted)] hover:text-[var(--color-text-secondary)] transition-colors"
                    >
                      {isExpanded ? "Less ▲" : "More ▾"}
                    </button>
                  </div>
                </div>

                {/* Expanded instructions */}
                {isExpanded && (
                  <div className="border-t border-[var(--color-border)] bg-[var(--color-bg-secondary)] px-5 py-4 animate-slide-in">
                    <p className="text-xs font-semibold text-[var(--color-text-muted)] uppercase tracking-wide mb-2">Full Instruction</p>
                    <p className="text-sm text-[var(--color-text-secondary)] leading-relaxed">{sup.base_instruction}</p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
