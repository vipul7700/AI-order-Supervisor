"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";

interface Supervisor {
  id: string;
  name: string;
  aggression_level: string;
}

interface CreateRunModalProps {
  onClose: () => void;
  onCreated: () => void;
}

export default function CreateRunModal({
  onClose,
  onCreated,
}: CreateRunModalProps) {
  const [supervisors, setSupervisors] = useState<Supervisor[]>([]);
  const [supervisorId, setSupervisorId] = useState("");
  const [orderId, setOrderId] = useState("");
  const [orderContext, setOrderContext] = useState(
    '{\n  "customer_name": "John Doe",\n  "total": 129.99,\n  "items": ["Widget A", "Widget B"],\n  "shipping_method": "express"\n}'
  );
  const [loading, setLoading] = useState(false);
  const [fetchingSuper, setFetchingSuper] = useState(true);

  useEffect(() => {
    api
      .getSupervisors()
      .then((s: Supervisor[]) => {
        setSupervisors(s);
        if (s.length > 0) setSupervisorId(s[0].id);
      })
      .finally(() => setFetchingSuper(false));
  }, []);

  const handleCreate = async () => {
    if (!supervisorId || !orderId.trim()) return;
    setLoading(true);
    try {
      const ctx = JSON.parse(orderContext);
      await api.createRun({
        supervisor_id: supervisorId,
        order_id: orderId.trim(),
        order_context: ctx,
      });
      onCreated();
    } catch {
      alert("Failed to create run. Check your JSON.");
    }
    setLoading(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm animate-fade-in">
      <div
        className="relative w-full max-w-lg mx-4 rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg-card)] p-6 shadow-2xl animate-slide-in"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] transition-colors"
        >
          ✕
        </button>

        <h2 className="text-lg font-bold mb-1">Create New Run</h2>
        <p className="text-sm text-[var(--color-text-muted)] mb-6">
          Start a new AI supervision run for an order
        </p>

        <div className="space-y-4">
          {/* Supervisor */}
          <div>
            <label className="block text-sm font-medium text-[var(--color-text-secondary)] mb-1.5">
              Supervisor Template
            </label>
            {fetchingSuper ? (
              <div className="h-10 shimmer rounded-lg" />
            ) : supervisors.length === 0 ? (
              <p className="text-sm text-red-400">
                No supervisors found. Create one first.
              </p>
            ) : (
              <select
                value={supervisorId}
                onChange={(e) => setSupervisorId(e.target.value)}
                className="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-secondary)] px-3 py-2.5 text-sm text-[var(--color-text-primary)] focus:border-[var(--color-accent)] focus:outline-none transition-colors"
              >
                {supervisors.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.aggression_level})
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Order ID */}
          <div>
            <label className="block text-sm font-medium text-[var(--color-text-secondary)] mb-1.5">
              Order ID
            </label>
            <input
              value={orderId}
              onChange={(e) => setOrderId(e.target.value)}
              placeholder="e.g. ORD-2026-0042"
              className="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-secondary)] px-3 py-2.5 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-accent)] focus:outline-none transition-colors"
            />
          </div>

          {/* Order Context */}
          <div>
            <label className="block text-sm font-medium text-[var(--color-text-secondary)] mb-1.5">
              Order Context (JSON)
            </label>
            <textarea
              value={orderContext}
              onChange={(e) => setOrderContext(e.target.value)}
              rows={5}
              className="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-secondary)] px-3 py-2.5 text-sm font-mono text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-accent)] focus:outline-none resize-none transition-colors"
            />
          </div>

          {/* Actions */}
          <div className="flex justify-end gap-3 pt-2">
            <button
              onClick={onClose}
              className="rounded-lg border border-[var(--color-border)] px-4 py-2.5 text-sm text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-elevated)] transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={handleCreate}
              disabled={loading || !supervisorId || !orderId.trim()}
              className="rounded-lg bg-gradient-to-r from-[var(--color-accent)] to-purple-600 px-6 py-2.5 text-sm font-semibold text-white shadow-lg shadow-[var(--color-accent-glow)] hover:shadow-xl disabled:opacity-50 transition-all hover:scale-[1.02]"
            >
              {loading ? (
                <span className="flex items-center gap-2">
                  <span className="h-4 w-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  Creating...
                </span>
              ) : (
                "⚡ Start Run"
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
