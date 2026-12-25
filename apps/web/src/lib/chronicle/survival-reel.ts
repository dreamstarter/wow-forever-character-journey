import type { ChronicleEventDto, ChronicleScreenshotDto } from "./types";

export interface CloseCallEntry {
  id: string;
  occurredAt: string;
  level: number;
  hpPct: number;
  hp: number | null;
  maxHp: number | null;
  targetName: string | null;
  zoneName: string | null;
  subzoneName: string | null;
  coordX: number | null;
  coordY: number | null;
  mapId: number | null;
  screenshotId: string | null;
  screenshotUrl: string | null;
}

function toFiniteNumber(raw: unknown): number | null {
  if (typeof raw === "number" && Number.isFinite(raw)) {
    return raw;
  }
  if (typeof raw === "string" && raw.trim() !== "") {
    const parsed = Number.parseFloat(raw);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

/**
 * Extracts normalized `CLOSE_CALL` entries sorted by lowest HP% first, then most recent.
 */
export function extractCloseCallEntries(
  events: readonly ChronicleEventDto[],
  screenshots: readonly ChronicleScreenshotDto[] = [],
): CloseCallEntry[] {
  const shotByEventId = new Map<string, ChronicleScreenshotDto>();
  for (const shot of screenshots) {
    if (shot.eventId && !shotByEventId.has(shot.eventId)) {
      shotByEventId.set(shot.eventId, shot);
    }
  }

  const entries: CloseCallEntry[] = [];
  for (const ev of events) {
    if (ev.eventType !== "CLOSE_CALL") continue;
    const rawPct = toFiniteNumber(ev.payload?.hpPct);
    const hp = toFiniteNumber(ev.payload?.hp);
    const maxHp = toFiniteNumber(ev.payload?.maxHp);
    const derivedPct =
      rawPct !== null
        ? rawPct
        : hp !== null && maxHp !== null && maxHp > 0
          ? (hp / maxHp) * 100
          : null;

    const hpPct =
      derivedPct !== null
        ? Number(Math.min(100, Math.max(0.1, derivedPct)).toFixed(1))
        : 15;

    const targetName =
      typeof ev.payload?.targetName === "string" && ev.payload.targetName.trim().length > 0
        ? ev.payload.targetName.trim()
        : null;

    const shot = shotByEventId.get(ev.id);

    entries.push({
      id: ev.id,
      occurredAt: ev.occurredAt,
      level: ev.level,
      hpPct,
      hp: hp !== null ? Math.max(0, Math.round(hp)) : null,
      maxHp: maxHp !== null ? Math.max(0, Math.round(maxHp)) : null,
      targetName,
      zoneName: ev.zoneName ?? ev.instanceName ?? null,
      subzoneName: ev.subzoneName ?? null,
      coordX: ev.coordX,
      coordY: ev.coordY,
      mapId: ev.mapId,
      screenshotId: shot?.id ?? null,
      screenshotUrl: shot?.signedUrl ?? null,
    });
  }

  return entries.sort((a, b) => {
    if (a.hpPct !== b.hpPct) return a.hpPct - b.hpPct;
    return (Date.parse(b.occurredAt) || 0) - (Date.parse(a.occurredAt) || 0);
  });
}

/**
 * Computes a deterministic 1–100 Survival Luck Index from recorded close calls.
 * Returns `null` when no close calls have been recorded.
 */
export function computeSurvivalLuckIndex(input: {
  closeCalls: ReadonlyArray<{ hpPct: number | null }>;
  currentLevel: number;
  isHardcore: boolean;
  hcStatus: "alive" | "fallen";
}): number | null {
  const count = input.closeCalls.length;
  if (count === 0) {
    return null;
  }

  const lowestHp = input.closeCalls.reduce((min, cc) => {
    const val = typeof cc.hpPct === "number" && Number.isFinite(cc.hpPct) ? cc.hpPct : 15;
    return Math.min(min, Math.max(0.1, val));
  }, 15);

  const countScore = Math.min(40, count * 8);
  const razorEdgeBonus = Math.min(35, Math.max(0, (15 - lowestHp) * 2.5));
  const levelWeight = Math.min(20, Math.max(0, Math.floor(input.currentLevel / 3)));
  const hcAliveBonus = input.isHardcore && input.hcStatus === "alive" ? 10 : 0;
  const fallenPenalty = input.isHardcore && input.hcStatus === "fallen" ? 22 : 0;

  const raw = Math.round(countScore + razorEdgeBonus + levelWeight + hcAliveBonus - fallenPenalty);
  return Math.min(100, Math.max(1, raw));
}
