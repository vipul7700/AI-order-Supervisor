"use client";
import { api } from "@/lib/api";
import { useState } from "react";

interface RunControlsProps {
  run: { id: string; status: string };
  onAction: () => void;
}

export default function RunControls({ run, onAction }: RunControlsProps) {
  const [loading, setLoading] = useState<string | null>(null);

  const handle = async (action: "pause" | "resume" | "terminate" | "interrupt") => {
    if (action === "terminate") {
      if (!confirm("Terminate this run? A final summary will be generated. This cannot be undone.")) return;
    }
    setLoading(action);
    try {
      if (action === "pause") await api.pauseRun(run.id);
      if (action === "resume") await api.resumeRun(run.id);
      if (action === "terminate") await api.terminateRun(run.id);
      if (action === "interrupt") await api.interruptRun(run.id);
      onAction();
    } catch (e) {
      alert(`Failed to ${action}: ${e instanceof Error ? e.message : "Unknown error"}`);
    }
    setLoading(null);
  };

  const isActive = ["running", "sleeping", "paused"].includes(run.status);
  if (!isActive) return null;

  const busy = (a: string) => loading === a;

  return (
    <div className="flex items-center gap-2 flex-wrap">
      {/* Interrupt — sleeping only */}
      {run.status === "sleeping" && (
        <button
          id="btn-interrupt"
          onClick={() => handle("interrupt")}
          disabled={loading !== null}
          className="btn btn-blue text-xs px-4 py-2"
          data-tooltip="Force immediate agent wake-up"
        >
          {busy("interrupt") ? <Spin /> : "🔔"}
          Interrupt
        </button>
      )}

      {/* Pause / Resume */}
      {run.status === "paused" ? (
        <button
          id="btn-resume"
          onClick={() => handle("resume")}
          disabled={loading !== null}
          className="btn btn-green text-xs px-4 py-2"
        >
          {busy("resume") ? <Spin /> : "▶"}
          Resume
        </button>
      ) : (
        <button
          id="btn-pause"
          onClick={() => handle("pause")}
          disabled={loading !== null}
          className="btn btn-amber text-xs px-4 py-2"
        >
          {busy("pause") ? <Spin /> : "⏸"}
          Pause
        </button>
      )}

      {/* Terminate */}
      <button
        id="btn-terminate"
        onClick={() => handle("terminate")}
        disabled={loading !== null}
        className="btn btn-danger text-xs px-4 py-2"
      >
        {busy("terminate") ? <Spin /> : "⏹"}
        Terminate
      </button>
    </div>
  );
}

function Spin() {
  return (
    <span className="inline-block h-3 w-3 rounded-full border-2 border-white/30 border-t-white animate-spin" />
  );
}
