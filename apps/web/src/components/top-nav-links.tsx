"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Archive,
  ChevronDown,
  Compass,
  GitCompareArrows,
  Menu,
  RefreshCw,
  ScrollText,
  Settings,
  Skull,
  Sparkles,
  Trophy,
  Upload,
  Users,
  X,
} from "lucide-react";

interface TopNavLinksProps {
  isAuthenticated: boolean;
  isFreeTier?: boolean;
}

interface DropdownItem {
  href: string;
  label: string;
  description: string;
  icon: typeof Skull;
  tone?: "default" | "gold" | "crimson";
}

const COMMUNITY_ITEMS: DropdownItem[] = [
  {
    href: "/hall-of-the-fallen",
    label: "Hall of the Fallen",
    description: "Hardcore memorials",
    icon: Skull,
    tone: "crimson",
  },
  {
    href: "/leaderboards",
    label: "Leaderboards",
    description: "Verified rankings",
    icon: Trophy,
    tone: "gold",
  },
  {
    href: "/compare",
    label: "Compare",
    description: "Side-by-side alts",
    icon: GitCompareArrows,
  },
];

const SYNC_ITEMS: DropdownItem[] = [
  {
    href: "/sync",
    label: "Sync Center",
    description: "SavedVariables & screenshots",
    icon: RefreshCw,
    tone: "gold",
  },
  {
    href: "/import",
    label: "Import",
    description: "Paste /hat export string",
    icon: Upload,
    tone: "gold",
  },
  {
    href: "/combat-logs",
    label: "Logs",
    description: "Combat log analyzer",
    icon: ScrollText,
  },
];

function pathMatches(pathname: string, href: string): boolean {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

function ActiveBar() {
  return (
    <span
      aria-hidden="true"
      className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-[var(--accent-gold)] shadow-[0_0_8px_rgba(229,184,92,0.55)]"
    />
  );
}

interface NavDropdownProps {
  label: string;
  icon: typeof Users;
  items: DropdownItem[];
  pathname: string;
}

function NavDropdown({ label, icon: Icon, items, pathname }: NavDropdownProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const itemRefs = useRef<Array<HTMLAnchorElement | null>>([]);
  const closeTimerRef = useRef<number | null>(null);
  const menuId = useId();

  const groupActive = items.some((item) => pathMatches(pathname, item.href));

  const clearCloseTimer = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [open]);

  useEffect(() => () => clearCloseTimer(), []);

  const focusItem = (index: number) => {
    const count = items.length;
    if (count === 0) return;
    const normalized = ((index % count) + count) % count;
    itemRefs.current[normalized]?.focus();
  };

  const handleTriggerKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setOpen(true);
      window.requestAnimationFrame(() => focusItem(0));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setOpen(true);
      window.requestAnimationFrame(() => focusItem(items.length - 1));
    } else if (event.key === "Escape" && open) {
      event.preventDefault();
      setOpen(false);
    }
  };

  const handleItemKeyDown = (
    event: React.KeyboardEvent<HTMLAnchorElement>,
    index: number,
  ) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      focusItem(index + 1);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      focusItem(index - 1);
    } else if (event.key === "Home") {
      event.preventDefault();
      focusItem(0);
    } else if (event.key === "End") {
      event.preventDefault();
      focusItem(items.length - 1);
    } else if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
    }
  };

  return (
    <div
      ref={containerRef}
      className="relative"
      onMouseEnter={() => {
        clearCloseTimer();
        setOpen(true);
      }}
      onMouseLeave={() => {
        clearCloseTimer();
        closeTimerRef.current = window.setTimeout(() => setOpen(false), 140);
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((prev) => !prev)}
        onKeyDown={handleTriggerKeyDown}
        className={`relative inline-flex h-14 shrink-0 items-center gap-1.5 whitespace-nowrap px-1.5 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-gold)]/60 focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-canvas)] ${
          groupActive || open
            ? "text-[var(--accent-gold)]"
            : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        }`}
      >
        <Icon className="h-3.5 w-3.5 text-[var(--accent-gold)]/85" />
        <span>{label}</span>
        <ChevronDown
          className={`h-3 w-3 transition-transform duration-150 ${open ? "rotate-180" : ""}`}
        />
        {groupActive && <ActiveBar />}
      </button>

      {open && (
        <div
          id={menuId}
          role="menu"
          aria-label={label}
          className="absolute top-[calc(100%-2px)] left-0 z-50 w-60 rounded-xl border border-[var(--border-brass)]/55 bg-[var(--bg-surface)]/98 p-1.5 shadow-[0_16px_40px_rgba(0,0,0,0.65)] backdrop-blur-md"
        >
          {items.map((item, idx) => {
            const ItemIcon = item.icon;
            const active = pathMatches(pathname, item.href);
            const iconColor =
              item.tone === "crimson"
                ? "text-red-400"
                : item.tone === "gold"
                  ? "text-[var(--accent-gold)]"
                  : "text-[var(--text-secondary)]";

            return (
              <Link
                key={item.href}
                ref={(el) => {
                  itemRefs.current[idx] = el;
                }}
                href={item.href}
                role="menuitem"
                aria-current={active ? "page" : undefined}
                onClick={() => setOpen(false)}
                onKeyDown={(e) => handleItemKeyDown(e, idx)}
                className={`group flex items-start gap-2.5 rounded-lg px-3 py-2 transition focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-gold)] ${
                  active
                    ? "bg-[var(--bg-elevated)] text-[var(--accent-gold)]"
                    : "text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]/80"
                }`}
              >
                <ItemIcon className={`mt-0.5 h-4 w-4 shrink-0 ${iconColor}`} />
                <span className="min-w-0">
                  <span className="block text-xs font-semibold">{item.label}</span>
                  <span className="block text-[11px] font-normal text-[var(--text-secondary)]">
                    {item.description}
                  </span>
                </span>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function TopNavLinks({ isAuthenticated, isFreeTier = true }: TopNavLinksProps) {
  const pathname = usePathname() ?? "/";
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!mobileOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [mobileOpen]);

  const guildsActive =
    pathMatches(pathname, "/guilds") || pathname === "/g" || pathname.startsWith("/g/");

  const linkClass = (active: boolean) =>
    `relative inline-flex h-14 shrink-0 items-center gap-1.5 whitespace-nowrap px-1.5 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-gold)]/60 focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-canvas)] ${
      active
        ? "text-[var(--accent-gold)]"
        : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
    }`;

  const pricingActive = pathMatches(pathname, "/pricing");

  return (
    <>
      {/* Desktop: 6 clean consolidated destinations */}
      <nav
        aria-label="Primary Navigation"
        className="hidden items-center gap-2 text-xs font-medium md:flex lg:gap-4"
      >
        <Link
          href="/"
          aria-current={pathMatches(pathname, "/") ? "page" : undefined}
          className={linkClass(pathMatches(pathname, "/"))}
        >
          <Compass className="h-3.5 w-3.5 text-[var(--accent-gold)]/85" />
          <span>Roster</span>
          {pathMatches(pathname, "/") && <ActiveBar />}
        </Link>

        <Link
          href="/guilds"
          aria-current={guildsActive ? "page" : undefined}
          className={linkClass(guildsActive)}
        >
          <Users className="h-3.5 w-3.5 text-[var(--accent-gold)]/85" />
          <span>Guilds</span>
          {guildsActive && <ActiveBar />}
        </Link>

        {isAuthenticated && (
          <Link
            href="/vault"
            title="Owner-Only Account Vault"
            aria-current={pathMatches(pathname, "/vault") ? "page" : undefined}
            className={linkClass(pathMatches(pathname, "/vault"))}
          >
            <Archive className="h-3.5 w-3.5 text-[var(--accent-gold)]/85" />
            <span>Vault</span>
            {pathMatches(pathname, "/vault") && <ActiveBar />}
          </Link>
        )}

        <NavDropdown
          label="Community"
          icon={Trophy}
          items={COMMUNITY_ITEMS}
          pathname={pathname}
        />

        <NavDropdown
          label="Sync"
          icon={RefreshCw}
          items={SYNC_ITEMS}
          pathname={pathname}
        />

        <Link
          href="/pricing"
          title="Solo Pro, Keepsake Posters & Guild Museums"
          aria-current={pricingActive ? "page" : undefined}
          className={
            isFreeTier
              ? `inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border px-2.5 py-1.5 font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-gold)]/60 ${
                  pricingActive
                    ? "border-[var(--accent-gold)] bg-[var(--accent-gold)]/20 text-[#fde68a]"
                    : "border-[var(--border-brass)]/75 bg-[var(--accent-gold)]/10 text-[var(--accent-gold)] hover:border-[var(--accent-gold)] hover:bg-[var(--accent-gold)]/18"
                }`
              : linkClass(pricingActive)
          }
        >
          <Sparkles className="h-3.5 w-3.5 text-[var(--accent-gold)]" />
          <span>Pricing</span>
          {!isFreeTier && pricingActive && <ActiveBar />}
        </Link>
      </nav>

      {/* Mobile Menu Toggle */}
      <button
        type="button"
        aria-expanded={mobileOpen}
        aria-label="Toggle navigation menu"
        onClick={() => setMobileOpen((prev) => !prev)}
        className="inline-flex items-center justify-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5 text-[var(--text-primary)] transition hover:border-[var(--border-brass)] md:hidden"
      >
        {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
      </button>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <nav
          aria-label="Mobile Navigation"
          className="fixed inset-x-0 top-14 z-50 max-h-[calc(100vh-3.5rem)] overflow-y-auto border-b border-[var(--border-brass)]/50 bg-[var(--bg-canvas)]/98 p-4 shadow-2xl backdrop-blur-md md:hidden"
        >
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-2">
              <Link
                href="/"
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-2 rounded-lg border px-3 py-2.5 font-medium ${
                  pathMatches(pathname, "/")
                    ? "border-[var(--border-brass)] bg-[var(--bg-elevated)] text-[var(--accent-gold)]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)]"
                }`}
              >
                <Compass className="h-4 w-4 text-[var(--accent-gold)]" />
                Roster
              </Link>

              <Link
                href="/guilds"
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-2 rounded-lg border px-3 py-2.5 font-medium ${
                  guildsActive
                    ? "border-[var(--border-brass)] bg-[var(--bg-elevated)] text-[var(--accent-gold)]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)]"
                }`}
              >
                <Users className="h-4 w-4 text-[var(--accent-gold)]" />
                Guilds
              </Link>

              {isAuthenticated && (
                <Link
                  href="/vault"
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center gap-2 rounded-lg border px-3 py-2.5 font-medium ${
                    pathMatches(pathname, "/vault")
                      ? "border-[var(--border-brass)] bg-[var(--bg-elevated)] text-[var(--accent-gold)]"
                      : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)]"
                  }`}
                >
                  <Archive className="h-4 w-4 text-[var(--accent-gold)]" />
                  Vault
                </Link>
              )}

              <Link
                href="/pricing"
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-2 rounded-lg border px-3 py-2.5 font-semibold ${
                  isFreeTier || pricingActive
                    ? "border-[var(--border-brass)]/80 bg-[var(--accent-gold)]/12 text-[var(--accent-gold)]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)]"
                }`}
              >
                <Sparkles className="h-4 w-4 text-[var(--accent-gold)]" />
                Pricing
              </Link>
            </div>

            <div>
              <div className="mb-1.5 px-1 font-mono-tabular text-[10px] tracking-widest text-[var(--text-secondary)] uppercase">
                Community
              </div>
              <div className="space-y-1">
                {COMMUNITY_ITEMS.map((item) => {
                  const ItemIcon = item.icon;
                  const active = pathMatches(pathname, item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileOpen(false)}
                      className={`flex items-center gap-2.5 rounded-lg border px-3 py-2 ${
                        active
                          ? "border-[var(--border-brass)] bg-[var(--bg-elevated)] text-[var(--accent-gold)]"
                          : "border-[var(--border-subtle)]/70 bg-[var(--bg-surface)]/80 text-[var(--text-primary)]"
                      }`}
                    >
                      <ItemIcon
                        className={`h-4 w-4 ${
                          item.tone === "crimson" ? "text-red-400" : "text-[var(--accent-gold)]"
                        }`}
                      />
                      <span>
                        <span className="font-semibold">{item.label}</span>
                        <span className="ml-2 text-[11px] text-[var(--text-secondary)]">
                          {item.description}
                        </span>
                      </span>
                    </Link>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="mb-1.5 px-1 font-mono-tabular text-[10px] tracking-widest text-[var(--text-secondary)] uppercase">
                Sync &amp; Import
              </div>
              <div className="space-y-1">
                {SYNC_ITEMS.map((item) => {
                  const ItemIcon = item.icon;
                  const active = pathMatches(pathname, item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileOpen(false)}
                      className={`flex items-center gap-2.5 rounded-lg border px-3 py-2 ${
                        active
                          ? "border-[var(--border-brass)] bg-[var(--bg-elevated)] text-[var(--accent-gold)]"
                          : "border-[var(--border-subtle)]/70 bg-[var(--bg-surface)]/80 text-[var(--text-primary)]"
                      }`}
                    >
                      <ItemIcon className="h-4 w-4 text-[var(--accent-gold)]" />
                      <span>
                        <span className="font-semibold">{item.label}</span>
                        <span className="ml-2 text-[11px] text-[var(--text-secondary)]">
                          {item.description}
                        </span>
                      </span>
                    </Link>
                  );
                })}
              </div>
            </div>
          </div>
        </nav>
      )}
    </>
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
