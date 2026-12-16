import { NextResponse } from "next/server";
import { z } from "zod";
import { getOptionalSessionUser } from "@/lib/auth/resolve-request-user";
import { loadComparisonForCharacterIds } from "@/lib/chronicle/compare-loader";
import { CompareNormalizeModeSchema } from "@/lib/chronicle/compare-presets-schema";

const UUID_SCHEMA = z.string().uuid();

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const rawIds = searchParams.get("ids") ?? "";
  const rawNormalize = searchParams.get("normalize") ?? "none";

  const parsedNormalize = CompareNormalizeModeSchema.safeParse(rawNormalize);
  const normalizeMode = parsedNormalize.success ? parsedNormalize.data : "none";

  const ids = rawIds
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  if (ids.length === 0) {
    return NextResponse.json(
      { error: "Provide 1 to 6 character UUIDs via ?ids=uuid1,uuid2." },
      { status: 400 },
    );
  }

  const invalid = ids.find((id) => !UUID_SCHEMA.safeParse(id).success);
  if (invalid) {
    return NextResponse.json(
      { error: `Invalid character UUID in ?ids: ${invalid}` },
      { status: 400 },
    );
  }

  const user = await getOptionalSessionUser().catch(() => null);
  const dataset = await loadComparisonForCharacterIds(ids, user?.userId ?? null, {
    normalizeMode,
  });

  return NextResponse.json(dataset);
}
