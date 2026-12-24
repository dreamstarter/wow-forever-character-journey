import { createHash, randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import {
  ExportCodecError,
  MAX_EXPORT_STRING_BYTES,
  decodeChronicleExport,
  normalizeCharacterSlug,
  normalizeRealmSlug,
} from "@hearth-and-trail/shared/export-codec";
import { getDb, schema } from "@/db";
import { computeImportSummaryStats } from "@/lib/chronicle/import-adapter";

const ImportRequestSchema = z.object({
  exportString: z.string().min(4).max(MAX_EXPORT_STRING_BYTES),
});

// Simple per-IP sliding window burst guard (Phase 1 anonymous import endpoint)
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 15;
const ipBuckets = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const existing = ipBuckets.get(ip);
  if (!existing || now > existing.resetAt) {
    ipBuckets.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
    if (ipBuckets.size > 5000) {
      for (const [k, v] of ipBuckets.entries()) {
        if (now > v.resetAt) ipBuckets.delete(k);
      }
    }
    return true;
  }
  if (existing.count >= RATE_MAX_REQUESTS) {
    return false;
  }
  existing.count += 1;
  return true;
}

function generateShortId(): string {
  return randomBytes(8).toString("base64url").slice(0, 10);
}

function normalizeRulesetSlug(raw: string, isHardcore: boolean): string {
  if (isHardcore) return "hardcore";
  const lower = raw.trim().toLowerCase();
  if (lower.includes("hardcore")) return "hardcore";
  if (lower.includes("roleplay") && lower.includes("pvp")) return "rp-pvp";
  if (lower === "rp-pvp" || lower === "rppvp" || lower === "rp pvp") return "rp-pvp";
  if (lower.includes("pvp")) return "pvp";
  if (lower.includes("roleplay") || lower === "rp") return "rp";
  return "normal";
}

export async function POST(request: NextRequest) {
  const forwarded = request.headers.get("x-forwarded-for");
  const clientIp = forwarded?.split(",")[0]?.trim() || "local";
  if (!checkRateLimit(clientIp)) {
    return NextResponse.json(
      { error: "Too many imports in a short window. Please wait a minute and try again." },
      { status: 429 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON request body." }, { status: 400 });
  }

  const parsedBody = ImportRequestSchema.safeParse(body);
  if (!parsedBody.success) {
    return NextResponse.json(
      { error: "Provide an exportString produced by /ht export (max 512 KB)." },
      { status: 400 },
    );
  }

  let decoded;
  try {
    decoded = decodeChronicleExport(parsedBody.data.exportString);
  } catch (err) {
    const message =
      err instanceof ExportCodecError ? err.message : "Failed to decode export string.";
    return NextResponse.json({ error: message }, { status: 400 });
  }

  const trimmed = parsedBody.data.exportString.trim();
  const payloadHash = createHash("sha256").update(trimmed).digest("hex");
  const realmSlug = normalizeRealmSlug(decoded.payload.meta);
  const characterSlug = normalizeCharacterSlug(decoded.payload.meta);
  const db = getDb();

  const [existing] = await db
    .select({
      shortId: schema.importedChronicles.shortId,
      realmSlug: schema.importedChronicles.realmSlug,
      characterSlug: schema.importedChronicles.characterSlug,
    })
    .from(schema.importedChronicles)
    .where(eq(schema.importedChronicles.payloadHash, payloadHash))
    .limit(1);

  if (existing) {
    return NextResponse.json({
      shortId: existing.shortId,
      sharePath: `/c/i/${existing.shortId}`,
      realmPath: `/c/${existing.realmSlug}/${existing.characterSlug}`,
      deduplicated: true,
      stats: decoded.stats,
    });
  }

  const summary = computeImportSummaryStats(decoded.payload);
  const rulesetSlug = normalizeRulesetSlug(
    String(decoded.payload.meta.ruleset ?? "Normal"),
    decoded.payload.meta.isHardcore,
  );
  const maxEventLevel = decoded.payload.events.reduce(
    (max, ev) => Math.max(max, ev.lvl),
    1,
  );
  const shortId = generateShortId();

  await db.insert(schema.importedChronicles).values({
    shortId,
    realmSlug,
    characterSlug,
    characterName: decoded.payload.meta.name,
    classFile: (decoded.payload.meta.class || "UNKNOWN").toUpperCase(),
    raceFile: decoded.payload.meta.race || "UNKNOWN",
    faction: decoded.payload.meta.faction || "Neutral",
    rulesetSlug,
    isHardcore: decoded.payload.meta.isHardcore || rulesetSlug === "hardcore",
    currentLevel: Math.max(decoded.payload.meta.level ?? 1, maxEventLevel),
    totalDeaths: summary.totalDeaths,
    bossKills: summary.bossKills,
    topLootName: summary.topLootName,
    topLootQuality: summary.topLootQuality,
    lastZone: summary.lastZone,
    payload: decoded.payload as unknown as Record<string, unknown>,
    payloadHash,
  });

  return NextResponse.json(
    {
      shortId,
      sharePath: `/c/i/${shortId}`,
      realmPath: `/c/${realmSlug}/${characterSlug}`,
      deduplicated: false,
      stats: decoded.stats,
    },
    { status: 201 },
  );
}
