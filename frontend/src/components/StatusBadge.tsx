type Status = "running" | "sleeping" | "paused" | "completed" | "terminated" | "pending" | string;
type Risk = "low" | "medium" | "high" | "critical" | string;

const STATUS_CONFIG: Record<string, { label: string; dot: string; chip: string }> = {
  running: {
    label: "Running",
    dot: "bg-blue-400",
    chip: "bg-blue-500/10 border border-blue-500/25 text-blue-300",
  },
  sleeping: {
    label: "Sleeping",
    dot: "bg-purple-400",
    chip: "bg-purple-500/10 border border-purple-500/25 text-purple-300",
  },
  paused: {
    label: "Paused",
    dot: "bg-amber-400 animate-pulse-dot",
    chip: "bg-amber-500/10 border border-amber-500/25 text-amber-300",
  },
  completed: {
    label: "Completed",
    dot: "bg-emerald-400",
    chip: "bg-emerald-500/10 border border-emerald-500/25 text-emerald-300",
  },
  terminated: {
    label: "Terminated",
    dot: "bg-red-400",
    chip: "bg-red-500/10 border border-red-500/25 text-red-300",
  },
  pending: {
    label: "Pending",
    dot: "bg-gray-400",
    chip: "bg-gray-500/10 border border-gray-500/25 text-gray-400",
  },
};

const RISK_CONFIG: Record<string, { label: string; icon: string; chip: string }> = {
  low: {
    label: "Low Risk",
    icon: "▼",
    chip: "bg-emerald-500/10 border border-emerald-500/25 text-emerald-300",
  },
  medium: {
    label: "Med Risk",
    icon: "◆",
    chip: "bg-amber-500/10 border border-amber-500/25 text-amber-300",
  },
  high: {
    label: "High Risk",
    icon: "▲",
    chip: "bg-orange-500/10 border border-orange-500/25 text-orange-300",
  },
  critical: {
    label: "Critical",
    icon: "⚠",
    chip: "bg-red-500/10 border border-red-500/25 text-red-300",
  },
};

export default function StatusBadge({ status }: { status: Status }) {
  const cfg = STATUS_CONFIG[status] ?? {
    label: status,
    dot: "bg-gray-400",
    chip: "bg-gray-500/10 border border-gray-500/25 text-gray-400",
  };

  const isRunning = status === "running";

  return (
    <span className={`chip ${cfg.chip}`}>
      <span className="relative flex h-1.5 w-1.5">
        {isRunning && (
          <span className="absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-60 animate-ping" />
        )}
        <span className={`relative inline-flex h-1.5 w-1.5 rounded-full ${cfg.dot}`} />
      </span>
      {cfg.label}
    </span>
  );
}

export function RiskBadge({ level }: { level: Risk }) {
  const cfg = RISK_CONFIG[level?.toLowerCase()] ?? {
    label: level ?? "Unknown",
    icon: "?",
    chip: "bg-gray-500/10 border border-gray-500/25 text-gray-400",
  };

  return (
    <span className={`chip ${cfg.chip}`}>
      <span className="text-[10px]">{cfg.icon}</span>
      {cfg.label}
    </span>
  );
}
