"use client";
import { api } from "@/lib/api";
import { useState } from "react";

interface InstructionPanelProps {
  runId: string;
  existing: string[];
  onAdd: () => void;
  disabled?: boolean;
}

export default function InstructionPanel({
  runId,
  existing,
  onAdd,
  disabled,
}: InstructionPanelProps) {
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const add = async () => {
    if (!text.trim()) return;
    setLoading(true);
    setError(null);
    setSuccess(false);
    try {
      await api.addInstruction(runId, text.trim());
      setText("");
      setSuccess(true);
      setTimeout(() => setSuccess(false), 2500);
      onAdd();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to add instruction");
    }
    setLoading(false);
  };

  return (
    <div className="card space-y-3">
      <h3 className="text-sm font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider">
        Extra Instructions
      </h3>

      {/* Existing list */}
      {existing?.length > 0 && (
        <ul className="space-y-1.5 max-h-32 overflow-y-auto">
          {existing.map((instr, i) => (
            <li
              key={i}
              className="flex items-start gap-2 rounded-lg bg-[var(--color-bg-elevated)] border border-[var(--color-border)] px-3 py-2"
            >
              <span className="text-[var(--color-accent)] text-xs mt-0.5 shrink-0">◆</span>
              <span className="text-xs text-[var(--color-text-secondary)] leading-relaxed">{instr}</span>
            </li>
          ))}
        </ul>
      )}

      {!existing?.length && (
        <p className="text-xs text-[var(--color-text-muted)] italic">No extra instructions yet</p>
      )}

      {/* Add instruction */}
      <textarea
        id="instruction-input"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Add an instruction for the agent…"
        rows={2}
        maxLength={2000}
        disabled={disabled || loading}
        className="input-base text-xs resize-none"
      />

      {error && (
        <p className="text-xs text-red-400">{error}</p>
      )}

      <button
        id="btn-add-instruction"
        onClick={add}
        disabled={disabled || loading || !text.trim()}
        className="btn btn-ghost w-full text-xs py-2 border-[var(--color-border-light)] hover:border-[var(--color-accent)]/30"
      >
        {loading ? (
          <span className="inline-block h-3 w-3 rounded-full border-2 border-[var(--color-text-secondary)]/30 border-t-[var(--color-text-secondary)] animate-spin" />
        ) : success ? (
          <span className="text-emerald-400">✓</span>
        ) : (
          "+"
        )}
        {success ? "Added!" : loading ? "Adding…" : "Add Instruction"}
      </button>

      {disabled && (
        <p className="text-xs text-center text-[var(--color-text-muted)]">
          Run must be active to add instructions
        </p>
      )}
    </div>
  );
}
