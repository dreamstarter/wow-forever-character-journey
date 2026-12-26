import { NextResponse, type NextRequest } from "next/server";
import { RegionSchema } from "@hearth-and-trail/shared";
import { getOptionalSessionUser } from "@/lib/auth/resolve-request-user";
import { isProfileTheme, type ProfileTheme } from "@/lib/billing/constants";
import { hasPaidKeepsakeForCharacter } from "@/lib/billing/entitlements";
import { loadFullChronicleWorkspace } from "@/lib/chronicle/load-chronicle";
import { buildJourneyPosterData } from "@/lib/poster/poster-data";
import { renderJourneyPosterPng } from "@/lib/poster/render-poster";

export const runtime = "nodejs";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ region: string; slug: string }> },
) {
  const { region: rawRegion, slug: rawSlug } = await context.params;
  const regionParsed = RegionSchema.safeParse(rawRegion.toLowerCase());
  if (!regionParsed.success) {
    return NextResponse.json({ error: "Invalid region." }, { status: 400 });
  }

  const user = await getOptionalSessionUser().catch(() => null);
  const workspace = await loadFullChronicleWorkspace({
    lookup: {
      kind: "canonical",
      region: regionParsed.data,
      slug: rawSlug.toLowerCase(),
    },
    viewerUserId: user?.userId ?? null,
    includeLockedForPoster: true,
  });

  if (!workspace) {
    return NextResponse.json({ error: "Chronicle not found." }, { status: 404 });
  }

  const rawTheme = request.nextUrl.searchParams.get("theme") ?? "parchment";
  const theme: ProfileTheme = isProfileTheme(rawTheme) ? rawTheme : "parchment";
  const wantDownload = request.nextUrl.searchParams.get("download") === "1";
  const showTrophies = request.nextUrl.searchParams.get("trophies") !== "0";
  const showMilestones = request.nextUrl.searchParams.get("milestones") !== "0";

  const unlocked =
    workspace.isOwner &&
    user !== null &&
    (await hasPaidKeepsakeForCharacter(user.userId, workspace.character.id));

  if (wantDownload && !unlocked) {
    return NextResponse.json(
      { error: "Unlock this Journey Poster keepsake to download the full unwatermarked HD PNG." },
      { status: 402 },
    );
  }

  const data = buildJourneyPosterData(workspace);
  const response = renderJourneyPosterPng(data, {
    theme,
    watermarked: !unlocked,
    showTrophies,
    showMilestones,
  });

  if (wantDownload && unlocked) {
    const safeSlug = workspace.character.slug.replace(/[^a-z0-9-]/gi, "") || "character";
    response.headers.set(
      "Content-Disposition",
      `attachment; filename="${safeSlug}-journey-poster.png"`,
    );
  }

  return response;
}
