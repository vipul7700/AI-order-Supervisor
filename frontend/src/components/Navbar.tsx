"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";

const links = [
  { href: "/", label: "Dashboard", icon: "◈" },
  { href: "/supervisors", label: "Supervisors", icon: "⚙" },
  { href: "/runs", label: "Runs", icon: "▸" },
];

export default function Navbar() {
  const path = usePathname();
  const [healthy, setHealthy] = useState<boolean | null>(null);

  useEffect(() => {
    const check = () =>
      api.health()
        .then((h) => setHealthy(h.status === "healthy"))
        .catch(() => setHealthy(false));
    check();
    const id = setInterval(check, 15000);
    return () => clearInterval(id);
  }, []);

  return (
    <header className="fixed top-0 left-0 right-0 z-50 h-16 border-b border-[var(--color-border)] bg-[rgba(6,11,20,0.92)] backdrop-blur-xl">
      <div className="mx-auto max-w-7xl h-full flex items-center justify-between px-6 lg:px-8">

        {/* Logo */}
        <Link href="/" className="flex items-center gap-2.5 group">
          <div className="relative flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-[var(--color-accent)] to-purple-600 shadow-lg shadow-[var(--color-accent-glow)] group-hover:shadow-[var(--color-accent)]/50 transition-shadow duration-300">
            <span className="text-white text-sm font-bold">◈</span>
          </div>
          <div className="leading-tight hidden sm:block">
            <span className="text-sm font-bold text-[var(--color-text-primary)]">Order</span>
            <span className="text-sm font-bold gradient-text"> Supervisor</span>
          </div>
        </Link>

        {/* Nav links */}
        <nav className="flex items-center gap-0.5">
          {links.map(({ href, label, icon }) => {
            const active = href === "/" ? path === "/" : path.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                className={`flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm font-medium transition-all duration-150 ${
                  active
                    ? "bg-[var(--color-accent-dim)] text-[var(--color-accent)] border border-[var(--color-accent)]/20"
                    : "text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-elevated)] hover:text-[var(--color-text-primary)] border border-transparent"
                }`}
              >
                <span className="text-base leading-none">{icon}</span>
                {label}
              </Link>
            );
          })}
        </nav>

        {/* Live status pill — connected to real API */}
        <div className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-all ${
          healthy === null
            ? "bg-[var(--color-bg-elevated)] border-[var(--color-border)] text-[var(--color-text-muted)]"
            : healthy
              ? "bg-emerald-500/10 border-emerald-500/25 text-emerald-400"
              : "bg-red-500/10 border-red-500/25 text-red-400"
        }`}>
          <span className={`h-1.5 w-1.5 rounded-full ${
            healthy === null ? "bg-[var(--color-text-muted)]" :
            healthy ? "bg-emerald-400 animate-pulse-dot" : "bg-red-400"
          }`} />
          {healthy === null ? "Connecting" : healthy ? "Live" : "Offline"}
        </div>

      </div>
    </header>
  );
}
