import { Skull } from "lucide-react";
import { getRulesetBadge } from "@/lib/format/wow";

interface RulesetBadgeProps {
  rulesetSlug: string;
  isHardcore?: boolean;
  hcStatus?: "alive" | "fallen" | string;
  size?: "xs" | "sm";
  showHardcoreStatus?: boolean;
  className?: string;
}

export function RulesetBadge({
  rulesetSlug,
  isHardcore = false,
  hcStatus,
  size = "xs",
  showHardcoreStatus = false,
  className = "",
}: RulesetBadgeProps) {
  const badge = getRulesetBadge(rulesetSlug);
  const sizeClass =
    size === "sm"
      ? "px-2.5 py-0.5 text-[11px]"
      : "px-2 py-0.5 text-[10px]";

  const label =
    showHardcoreStatus && isHardcore
      ? hcStatus === "fallen"
        ? "Hardcore • Fallen"
        : "Hardcore • Alive"
      : badge.label;

  return (
    <span
      style={{
        backgroundColor: badge.bg,
        color: badge.text,
        borderColor: badge.border,
      }}
      className={`inline-flex shrink-0 items-center gap-1 rounded-full border font-mono font-semibold uppercase tracking-wide ${sizeClass} ${className}`.trim()}
    >
      {isHardcore && <Skull className="h-2.5 w-2.5" />}
      {label}
    </span>
  );
}
