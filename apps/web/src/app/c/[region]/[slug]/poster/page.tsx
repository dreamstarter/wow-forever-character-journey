import { notFound } from "next/navigation";
import { RegionSchema } from "@hearth-and-trail/shared";
import { PosterStudioClient } from "@/components/poster/poster-studio-client";
import { getOptionalSessionUser } from "@/lib/auth/resolve-request-user";
import { hasPaidKeepsakeForCharacter, type ProfileTheme } from "@/lib/billing/entitlements";
import { resolveChronicleCharacter } from "@/lib/chronicle/load-chronicle";

export const dynamic = "force-dynamic";

const VALID_THEMES = new Set<ProfileTheme>([
  "standard",
  "parchment",
  "dark_fantasy",
  "class_themed",
]);

export default async function CharacterPosterPage({
  params,
  searchParams,
}: {
  params: Promise<{ region: string; slug: string }>;
  searchParams: Promise<{ theme?: string; checkout?: string }>;
}) {
  const { region: rawRegion, slug: rawSlug } = await params;
  const query = await searchParams;
  const regionParsed = RegionSchema.safeParse(rawRegion.toLowerCase());
  if (!regionParsed.success) {
    notFound();
  }

  const user = await getOptionalSessionUser().catch(() => null);
  const resolved = await resolveChronicleCharacter({
    lookup: {
      kind: "canonical",
      region: regionParsed.data,
      slug: rawSlug.toLowerCase(),
    },
    viewerUserId: user?.userId ?? null,
  });

  if (!resolved) {
    notFound();
  }

  const unlocked =
    resolved.isOwner &&
    user !== null &&
    (await hasPaidKeepsakeForCharacter(user.userId, resolved.character.id));

  const initialTheme: ProfileTheme =
    query.theme && VALID_THEMES.has(query.theme as ProfileTheme)
      ? (query.theme as ProfileTheme)
      : "parchment";

  return (
    <PosterStudioClient
      characterId={resolved.character.id}
      characterName={`${resolved.character.firstName} ${resolved.character.surname}`.trim()}
      region={resolved.character.region}
      slug={resolved.character.slug}
      isOwner={resolved.isOwner}
      unlocked={unlocked}
      initialTheme={initialTheme}
      checkoutStatus={query.checkout ?? null}
    />
  );
}
