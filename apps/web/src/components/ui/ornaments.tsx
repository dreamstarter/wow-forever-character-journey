import type { HTMLAttributes } from "react";

interface CornerBracketsProps {
  tone?: "gold" | "crimson";
  size?: "sm" | "md";
}

export function CornerBrackets({
  tone = "gold",
  size = "md",
}: CornerBracketsProps) {
  const colorClass =
    tone === "crimson"
      ? "border-red-400/75"
      : "border-[var(--accent-gold)]/70";
  const dimClass = size === "sm" ? "h-2.5 w-2.5" : "h-3.5 w-3.5";

  return (
    <>
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute top-0 left-0 z-20 ${dimClass} rounded-tl-sm border-t-2 border-l-2 ${colorClass}`}
      />
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute top-0 right-0 z-20 ${dimClass} rounded-tr-sm border-t-2 border-r-2 ${colorClass}`}
      />
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute bottom-0 left-0 z-20 ${dimClass} rounded-bl-sm border-b-2 border-l-2 ${colorClass}`}
      />
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute right-0 bottom-0 z-20 ${dimClass} rounded-br-sm border-r-2 border-b-2 ${colorClass}`}
      />
    </>
  );
}

export function SectionDivider({
  className = "",
  ...rest
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      aria-hidden="true"
      className={`flex items-center gap-3 ${className}`}
      {...rest}
    >
      <div className="h-px flex-1 bg-gradient-to-r from-transparent via-[var(--border-brass)]/50 to-[var(--border-brass)]/80" />
      <span className="inline-block h-2 w-2 rotate-45 border border-[var(--accent-gold)]/80 bg-[var(--bg-elevated)] shadow-[0_0_8px_rgba(229,184,92,0.35)]" />
      <div className="h-px flex-1 bg-gradient-to-l from-transparent via-[var(--border-brass)]/50 to-[var(--border-brass)]/80" />
    </div>
  );
}
