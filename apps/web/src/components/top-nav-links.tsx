"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Archive,
  Compass,
  GitCompareArrows,
  RefreshCw,
  ScrollText,
  Settings,
  Skull,
  Sparkles,
  Trophy,
  Upload,
} from "lucide-react";

interface TopNavLinksProps {
  isAuthenticated: boolean;
}

export function TopNavLinks({ isAuthenticated }: TopNavLinksProps) {
  const pathname = usePathname() ?? "/";

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);

  const linkClass = (href: string, tone: "gold" | "crimson" = "gold") => {
    const active = isActive(href);
    const base =
      "relative inline-flex h-14 shrink-0 items-center gap-1.5 whitespace-nowrap px-1 transition";
    if (tone === "crimson") {
      return `${base} ${
        active
          ? "text-red-300"
          : "text-[var(--text-secondary)] hover:text-red-300"
      }`;
    }
    return `${base} ${
      active
        ? "text-[var(--accent-gold)]"
        : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
    }`;
  };

  const indicator = (href: string, tone: "gold" | "crimson" = "gold") => {
    if (!isActive(href)) return null;
    return (
      <span
        aria-hidden="true"
        className={`absolute inset-x-0 bottom-0 h-0.5 rounded-full ${
          tone === "crimson"
            ? "bg-red-400 shadow-[0_0_8px_rgba(248,113,113,0.65)]"
            : "bg-[var(--accent-gold)] shadow-[0_0_8px_rgba(229,184,92,0.55)]"
        }`}
      />
    );
  };

  return (
    <nav
      aria-label="Primary Navigation"
      className="hat-scrollbar-none flex items-center gap-1.5 overflow-x-auto text-xs font-medium sm:gap-2.5 xl:gap-3"
    >
      <Link
        href="/"
        aria-label="Roster"
        aria-current={isActive("/") ? "page" : undefined}
        className={linkClass("/")}
      >
        <Compass className="h-3.5 w-3.5 text-[var(--accent-gold)]/85" />
        <span>Roster</span>
        {indicator("/")}
      </Link>

      {isAuthenticated && (
        <Link
          href="/vault"
          aria-label="Account Vault"
          title="Owner-Only Account Vault"
          aria-current={isActive("/vault") ? "page" : undefined}
          className={linkClass("/vault")}
        >
          <Archive className="h-3.5 w-3.5 text-[var(--accent-gold)]/85" />
          <span className="hidden sm:inline">Vault</span>
          {indicator("/vault")}
        </Link>
      )}

      <Link
        href="/hall-of-the-fallen"
        aria-label="Hall of the Fallen"
        title="Hall of the Fallen"
        aria-current={isActive("/hall-of-the-fallen") ? "page" : undefined}
        className={linkClass("/hall-of-the-fallen", "crimson")}
      >
        <Skull className="h-3.5 w-3.5 text-red-400" />
        <span className="hidden 2xl:inline">Hall of the Fallen</span>
        <span className="2xl:hidden">Fallen</span>
        {indicator("/hall-of-the-fallen", "crimson")}
      </Link>

      <Link
        href="/compare"
        aria-label="Compare Alts"
        title="Compare Alts"
        aria-current={isActive("/compare") ? "page" : undefined}
        className={linkClass("/compare")}
      >
        <GitCompareArrows className="h-3.5 w-3.5" />
        <span className="hidden md:inline">Compare</span>
        {indicator("/compare")}
      </Link>

      <Link
        href="/leaderboards"
        aria-label="Leaderboards"
        title="Verified Community Leaderboards"
        aria-current={isActive("/leaderboards") ? "page" : undefined}
        className={linkClass("/leaderboards")}
      >
        <Trophy className="h-3.5 w-3.5 text-[var(--accent-gold)]/85" />
        <span className="hidden xl:inline">Leaderboards</span>
        <span className="hidden md:inline xl:hidden">Ranks</span>
        {indicator("/leaderboards")}
      </Link>

      <Link
        href="/combat-logs"
        aria-label="Combat Logs"
        title="Combat Logs"
        aria-current={isActive("/combat-logs") ? "page" : undefined}
        className={linkClass("/combat-logs")}
      >
        <ScrollText className="h-3.5 w-3.5" />
        <span className="hidden md:inline">Logs</span>
        {indicator("/combat-logs")}
      </Link>

      <Link
        href="/import"
        aria-label="Import Chronicle"
        title="Import /ht export String"
        aria-current={isActive("/import") ? "page" : undefined}
        className={linkClass("/import")}
      >
        <Upload className="h-3.5 w-3.5 text-[var(--accent-gold)]/85" />
        <span className="hidden sm:inline">Import</span>
        {indicator("/import")}
      </Link>

      <Link
        href="/pricing"
        aria-label="Pricing"
        title="Solo Pro & Keepsake Posters"
        aria-current={isActive("/pricing") ? "page" : undefined}
        className={linkClass("/pricing")}
      >
        <Sparkles className="h-3.5 w-3.5 text-[var(--accent-gold)]/85" />
        <span className="hidden lg:inline">Pricing</span>
        {indicator("/pricing")}
      </Link>

      <Link
        href="/sync"
        aria-label="Sync Center"
        title="Sync Center"
        aria-current={isActive("/sync") ? "page" : undefined}
        className={linkClass("/sync")}
      >
        <RefreshCw className="h-3.5 w-3.5" />
        <span className="hidden 2xl:inline">Sync Center</span>
        <span className="hidden sm:inline 2xl:hidden">Sync</span>
        {indicator("/sync")}
      </Link>
    </nav>
  );
}

export function AccountSettingsLink({ label }: { label?: string | null }) {
  const pathname = usePathname() ?? "/";
  const active = pathname === "/settings" || pathname.startsWith("/settings/");

  return (
    <Link
      href="/settings"
      aria-label={label ? `Account Settings (${label})` : "Account Settings"}
      title={label ? `Account Settings (${label})` : "Account Settings"}
      aria-current={active ? "page" : undefined}
      className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border px-2.5 py-1.5 font-medium transition ${
        active
          ? "border-[var(--border-brass)] bg-[var(--bg-elevated)] text-[var(--accent-gold)]"
          : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-brass)] hover:text-[var(--text-primary)]"
      }`}
    >
      <Settings className="h-3.5 w-3.5 shrink-0" />
      <span className="hidden sm:inline">Settings</span>
    </Link>
  );
}
