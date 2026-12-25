import type { CSSProperties, ReactNode } from "react";

export const DARK_CHART_TOOLTIP_STYLE: CSSProperties = {
  backgroundColor: "#0B0E14",
  borderColor: "#263044",
  borderRadius: "8px",
  fontSize: "12px",
  color: "#F1EDE4",
};

export const DARK_CHART_GRID_STROKE = "rgba(38, 48, 68, 0.55)";
export const DARK_CHART_AXIS_STROKE = "#64748B";

export function ChartTooltipFrame({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-lg border border-[var(--border-brass)]/80 bg-[var(--bg-canvas)]/95 px-3 py-2 text-xs shadow-xl ${className}`.trim()}
    >
      {children}
    </div>
  );
}
