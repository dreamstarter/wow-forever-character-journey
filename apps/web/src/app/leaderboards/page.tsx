import type { Metadata } from "next";
import { LeaderboardsClient } from "@/components/community/leaderboards-client";
import { getOptionalSessionUser } from "@/lib/auth/resolve-request-user";
import { listActivePublicGuilds } from "@/lib/community/community-loader";
import { loadPublicLeaderboards } from "@/lib/community/leaderboards-loader";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Community Leaderboards — Hearth and Trail",
  description:
    "Battle.net-verified, anti-tamper-checked WoW: Forever leveling speed and Hardcore survival leaderboards.",
};

export default async function LeaderboardsPage() {
  const [user, summary, activeGuilds] = await Promise.all([
    getOptionalSessionUser().catch(() => null),
    loadPublicLeaderboards(),
    listActivePublicGuilds(9).catch(() => []),
  ]);

  return (
    <LeaderboardsClient
      summary={summary}
      activeGuilds={activeGuilds}
      isAuthenticated={Boolean(user)}
    />
  );
}
