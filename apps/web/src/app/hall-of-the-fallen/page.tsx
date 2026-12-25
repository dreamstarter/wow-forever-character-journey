import type { Metadata } from "next";
import { HallOfTheFallenClient } from "@/components/hall/hall-of-the-fallen-client";
import { getOptionalSessionUser } from "@/lib/auth/resolve-request-user";
import { loadHardcoreCohortOverview } from "@/lib/chronicle/benchmarks-loader";
import { loadHallOfTheFallen } from "@/lib/community/hall-of-the-fallen-loader";

export const metadata: Metadata = {
  title: "Hall of the Fallen — Hearth and Trail",
  description:
    "Hardcore memorials honoring fallen World of Warcraft: Forever heroes, their final moments, killer attributions, and level milestones.",
  openGraph: {
    title: "Hall of the Fallen — Hearth and Trail",
    description:
      "Hardcore memorials honoring fallen World of Warcraft: Forever heroes, their final moments, and survival journeys.",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Hall of the Fallen — Hearth and Trail",
    description:
      "Hardcore memorials honoring fallen World of Warcraft: Forever heroes and their final moments.",
  },
};

export const dynamic = "force-dynamic";

export default async function HallOfTheFallenPage() {
  const user = await getOptionalSessionUser().catch(() => null);

  const [initialEntries, cohortOverview] = await Promise.all([
    loadHallOfTheFallen({ viewerUserId: user?.userId ?? null, limit: 24 }),
    loadHardcoreCohortOverview().catch(() => null),
  ]);

  return (
    <HallOfTheFallenClient
      isAuthenticated={Boolean(user)}
      initialEntries={initialEntries}
      cohortOverview={cohortOverview}
    />
  );
}
