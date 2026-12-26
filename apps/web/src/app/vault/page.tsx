import type { Metadata } from "next";
import Link from "next/link";
import { Lock } from "lucide-react";
import { AccountVaultClient } from "@/components/vault/account-vault-client";
import { CornerBrackets } from "@/components/ui/ornaments";
import { getOptionalSessionUser } from "@/lib/auth/resolve-request-user";
import { getUserEntitlements } from "@/lib/billing/entitlements";
import { loadAccountEconomy } from "@/lib/vault/load-economy";
import { loadAccountVault } from "@/lib/vault/load-vault";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Account Vault — Hearth and Trail",
  description:
    "Private owner-only cross-alt inventory, bank, currencies, professions, reputations, and raid lockouts for WoW: Forever.",
};

export default async function VaultPage() {
  const user = await getOptionalSessionUser().catch(() => null);

  if (!user) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
        <section className="relative overflow-hidden rounded-2xl border border-[var(--border-brass)]/55 bg-[var(--bg-surface)] p-8 text-center shadow-2xl">
          <CornerBrackets tone="gold" size="md" />
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-[var(--border-brass)] bg-[var(--bg-elevated)] text-[var(--accent-gold)]">
            <Lock className="h-5 w-5" />
          </div>
          <h1 className="mt-4 font-display text-2xl font-semibold text-[var(--accent-gold)]">
            Owner-Only Account Vault
          </h1>
          <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-[var(--text-secondary)]">
            Your bags, bank tabs, currencies, professions, reputations, and raid lockouts are
            strictly private and protected by database row-level security. Sign in to inspect your
            roster&apos;s vault.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              href="/login?next=/vault"
              className="rounded-lg border border-[var(--border-brass)] bg-[var(--bg-elevated)] px-5 py-2.5 text-xs font-semibold text-[var(--accent-gold)] transition hover:bg-[var(--border-brass)]/20"
            >
              Sign In to Open Account Vault
            </Link>
            <Link
              href="/"
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-2.5 text-xs font-medium text-[var(--text-secondary)] transition hover:text-[var(--text-primary)]"
            >
              Return to Roster
            </Link>
          </div>
        </section>
      </main>
    );
  }

  const [vault, entitlements] = await Promise.all([
    loadAccountVault(user.userId),
    getUserEntitlements(user.userId).catch(() => null),
  ]);
  const isSoloPro = entitlements?.isSoloPro ?? false;
  const economy = await loadAccountEconomy(user.userId, isSoloPro);
  return (
    <AccountVaultClient
      initialVault={vault}
      initialEconomy={economy}
      isSoloPro={isSoloPro}
    />
  );
}
