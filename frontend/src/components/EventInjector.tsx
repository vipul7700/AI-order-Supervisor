"use client";
import { api } from "@/lib/api";
import { useState } from "react";

const EVENTS = [
  { value: "order_created", label: "Order Created", tier: "HIGH" },
  { value: "payment_confirmed", label: "Payment Confirmed", tier: "HIGH" },
  { value: "payment_failed", label: "Payment Failed", tier: "HIGH" },
  { value: "shipment_created", label: "Shipment Created", tier: "HIGH" },
  { value: "shipment_delayed", label: "Shipment Delayed", tier: "HIGH" },
  { value: "refund_requested", label: "Refund Requested", tier: "HIGH" },
  { value: "customer_message_received", label: "Customer Message", tier: "MEDIUM" },
  { value: "no_update_for_n_hours", label: "No Update (N hours)", tier: "MEDIUM" },
  { value: "delivered", label: "✓ Delivered (Terminal)", tier: "TERMINAL" },
];

const TIER_STYLES: Record<string, string> = {
  HIGH: "text-orange-400",
  MEDIUM: "text-amber-400",
  TERMINAL: "text-emerald-400",
};

interface EventInjectorProps {
  runId: string;
  onEvent: () => void;
  disabled?: boolean;
}

export default function EventInjector({ runId, onEvent, disabled }: EventInjectorProps) {
  const [event, setEvent] = useState("payment_confirmed");
  const [payload, setPayload] = useState("");
  const [loading, setLoading] = useState(false);
  const [lastResult, setLastResult] = useState<{ ok: boolean; msg: string } | null>(null);

  const inject = async () => {
    setLoading(true);
    setLastResult(null);
    try {
      let parsedPayload = {};
      if (payload.trim()) {
        try {
          parsedPayload = JSON.parse(payload);
        } catch {
          setLastResult({ ok: false, msg: "Invalid JSON payload" });
          setLoading(false);
          return;
        }
      }
      const result = await api.injectEvent(runId, event, parsedPayload);
      setLastResult({
        ok: true,
        msg: `${result.action} · importance: ${result.classification?.importance ?? "—"}`,
      });
      onEvent();
    } catch (e) {
      setLastResult({ ok: false, msg: e instanceof Error ? e.message : "Failed to inject event" });
    }
    setLoading(false);
  };

  const selectedTier = EVENTS.find((e) => e.value === event)?.tier ?? "MEDIUM";

  return (
    <div className="card space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider">
          Inject Event
        </h3>
        <span className={`text-xs font-bold ${TIER_STYLES[selectedTier]}`}>
          {selectedTier}
        </span>
      </div>

      <select
        id="event-type-select"
        value={event}
        onChange={(e) => setEvent(e.target.value)}
        disabled={disabled || loading}
        className="input-base text-sm"
      >
        {EVENTS.map((e) => (
          <option key={e.value} value={e.value}>
            {e.label}
          </option>
        ))}
      </select>

      <textarea
        id="event-payload-input"
        value={payload}
        onChange={(e) => setPayload(e.target.value)}
        placeholder='Payload JSON (optional): {"amount": 99.99}'
        rows={2}
        disabled={disabled || loading}
        className="input-base text-xs font-mono resize-none"
      />

      <button
        id="btn-inject-event"
        onClick={inject}
        disabled={disabled || loading}
        className="btn btn-primary w-full text-sm py-2.5"
      >
        {loading ? (
          <span className="inline-block h-3.5 w-3.5 rounded-full border-2 border-white/30 border-t-white animate-spin" />
        ) : (
          "⚡"
        )}
        {loading ? "Injecting…" : "Inject Event"}
      </button>

      {/* Result feedback */}
      {lastResult && (
        <div
          className={`rounded-lg px-3 py-2 text-xs animate-slide-up ${
            lastResult.ok
              ? "bg-emerald-500/10 border border-emerald-500/20 text-emerald-300"
              : "bg-red-500/10 border border-red-500/20 text-red-300"
          }`}
        >
          {lastResult.ok ? "✓ " : "✗ "}
          {lastResult.msg}
        </div>
      )}

      {disabled && (
        <p className="text-xs text-center text-[var(--color-text-muted)]">
          Run must be active to inject events
        </p>
      )}
    </div>
  );
}
