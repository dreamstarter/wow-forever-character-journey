import { NextResponse, type NextRequest } from "next/server";
import { RegionSchema } from "@hearth-and-trail/shared";
import { getOptionalSessionUser } from "@/lib/auth/resolve-request-user";
import { hasPaidKeepsakeForCharacter, type ProfileTheme } from "@/lib/billing/entitlements";
import { loadFullChronicleWorkspace } from "@/lib/chronicle/load-chronicle";
import { buildJourneyPosterData } from "@/lib/poster/poster-data";
import { renderJourneyPosterPng } from "@/lib/poster/render-poster";

export const runtime = "nodejs";

const VALID_THEMES = new Set<ProfileTheme>([
  "standard",
  "parchment",
  "dark_fantasy",
  "class_themed",
]);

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
  });

  if (!workspace) {
    return NextResponse.json({ error: "Chronicle not found." }, { status: 404 });
  }

  const rawTheme = request.nextUrl.searchParams.get("theme") ?? "parchment";
  const theme: ProfileTheme = VALID_THEMES.has(rawTheme as ProfileTheme)
    ? (rawTheme as ProfileTheme)
    : "parchment";
  const wantDownload = request.nextUrl.searchParams.get("download") === "1";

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
