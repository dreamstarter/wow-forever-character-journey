import { getLevelBracket } from "@hearth-and-trail/shared/coords";

export interface AnalyticsEventInput {
  eventType: string;
  occurredAt: string;
  level: number;
  playedSeconds: number | null;
  moneyCopper: number | null;
  zoneName: string | null;
  instanceName?: string | null;
  payload?: Record<string, unknown>;
}

export interface AnalyticsSnapshotInput {
  capturedAt: string;
  level: number;
  playedSeconds: number | null;
  moneyCopper: number | null;
  zoneName: string | null;
}

export interface LevelingPoint {
  level: number;
  playedHours: number;
  deltaHours: number;
  zone: string;
  occurredAt: string;
}

export interface GoldPoint {
  ts: number;
  dateLabel: string;
  level: number;
  moneyCopper: number;
  goldValue: number;
  deltaCopper: number;
  callout?: string;
}

export type ZoneTimeSource = "played" | "mixed" | "estimated";

export interface ZoneBreakdownEntry {
  zone: string;
  eventCount: number;
  deathCount: number;
  estimatedMinutes: number;
  playedMinutes: number;
  timeSource: ZoneTimeSource;
  deathsPerHour: number;
  goldDeltaCopper: number;
  goldPerHour: number | null;
}

export interface GoldRateBracketEntry {
  bracketKey: string;
  label: string;
  playedHours: number;
  netGold: number;
  earnedGold: number;
  netGoldPerHour: number | null;
  earnedGoldPerHour: number | null;
  dataQuality: "played" | "insufficient";
}

export interface GoldRateSummary {
  trackedPlayedHours: number;
  netGoldPerHour: number | null;
  earnedGoldPerHour: number | null;
  byLevelBracket: GoldRateBracketEntry[];
}

export interface DeathBracketEntry {
  bracketKey: string;
  label: string;
  deathCount: number;
  playedHours: number;
  deathsPerHour: number | null;
}

export interface DeathExposureSummary {
  totalDeaths: number;
  overallDeathsPerHour: number | null;
  byLevelBracket: DeathBracketEntry[];
  byZone: Array<{
    zone: string;
    deathCount: number;
    estimatedMinutes: number;
    deathsPerHour: number;
    timeSource: ZoneTimeSource;
  }>;
}

export interface AnalyticsDataQuality {
  totalEvents: number;
  eventsWithPlayed: number;
  playedCoveragePct: number;
  trackedLevelsCount: number;
  hasSparsePlayed: boolean;
  note: string | null;
}

export interface ChronicleAnalytics {
  levelingCurve: LevelingPoint[];
  goldCurve: GoldPoint[];
  zoneBreakdown: ZoneBreakdownEntry[];
  goldRates: GoldRateSummary;
  deathExposure: DeathExposureSummary;
  dataQuality: AnalyticsDataQuality;
}

const MAX_PLAYED_ZONE_SEGMENT_SEC = 6 * 3600;
const MAX_PLAYED_STEP_SEC = 24 * 3600;
const MIN_PLAYED_SPAN_HOURS_FOR_RATE = 0.25;

const UTC_DATE_FORMATTER = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

function parseIsoMs(iso: string): number {
  const parsed = Date.parse(iso);
  return Number.isFinite(parsed) ? parsed : 0;
}

function formatDateLabel(ms: number): string {
  return UTC_DATE_FORMATTER.format(new Date(ms));
}

function resolveZoneLabel(ev: AnalyticsEventInput): string | null {
  const zone = ev.zoneName?.trim();
  if (zone) return zone;
  const inst = ev.instanceName?.trim();
  if (inst) return inst;
  return null;
}

export function buildLevelingCurve(
  events: AnalyticsEventInput[],
  snapshots: AnalyticsSnapshotInput[],
): LevelingPoint[] {
  const byLevel = new Map<
    number,
    { ms: number; playedSeconds: number; zone: string; occurredAt: string }
  >();

  // Prefer earliest LEVEL_UP event per level
  for (const ev of events) {
    if (ev.eventType !== "LEVEL_UP" || ev.playedSeconds === null) {
      continue;
    }
    const ms = parseIsoMs(ev.occurredAt);
    const existing = byLevel.get(ev.level);
    if (!existing || ms < existing.ms) {
      byLevel.set(ev.level, {
        ms,
        playedSeconds: Math.max(0, ev.playedSeconds),
        zone: ev.zoneName?.trim() || "Unknown",
        occurredAt: ev.occurredAt,
      });
    }
  }

  // Fallback to snapshots for levels not covered by LEVEL_UP events
  const snapshotFallbackByLevel = new Map<
    number,
    { ms: number; playedSeconds: number; zone: string; occurredAt: string }
  >();
  for (const snap of snapshots) {
    if (snap.playedSeconds === null || byLevel.has(snap.level)) {
      continue;
    }
    const ms = parseIsoMs(snap.capturedAt);
    const existing = snapshotFallbackByLevel.get(snap.level);
    if (!existing || ms < existing.ms) {
      snapshotFallbackByLevel.set(snap.level, {
        ms,
        playedSeconds: Math.max(0, snap.playedSeconds),
        zone: snap.zoneName?.trim() || "Unknown",
        occurredAt: snap.capturedAt,
      });
    }
  }

  for (const [level, point] of snapshotFallbackByLevel.entries()) {
    byLevel.set(level, point);
  }

  const sortedLevels = Array.from(byLevel.entries()).sort(
    ([a], [b]) => a - b,
  );

  const curve: LevelingPoint[] = [];
  let prevHours = 0;

  for (const [level, point] of sortedLevels) {
    const rawHours = Number((point.playedSeconds / 3600).toFixed(2));
    const playedHours =
      curve.length === 0 ? rawHours : Math.max(prevHours, rawHours);
    const deltaHours =
      curve.length === 0
        ? playedHours
        : Number((playedHours - prevHours).toFixed(2));

    curve.push({
      level,
      playedHours,
      deltaHours,
      zone: point.zone,
      occurredAt: point.occurredAt,
    });

    prevHours = playedHours;
  }

  return curve;
}

function buildGoldCurve(
  events: AnalyticsEventInput[],
  snapshots: AnalyticsSnapshotInput[],
): GoldPoint[] {
  const rawPoints: Array<{ ms: number; level: number; moneyCopper: number }> =
    [];

  for (const ev of events) {
    if (ev.moneyCopper === null) {
      continue;
    }
    if (ev.eventType === "LOGOUT" && ev.moneyCopper === 0) {
      continue;
    }
    rawPoints.push({
      ms: parseIsoMs(ev.occurredAt),
      level: ev.level,
      moneyCopper: ev.moneyCopper,
    });
  }

  for (const snap of snapshots) {
    if (snap.moneyCopper === null) {
      continue;
    }
    rawPoints.push({
      ms: parseIsoMs(snap.capturedAt),
      level: snap.level,
      moneyCopper: snap.moneyCopper,
    });
  }

  rawPoints.sort((a, b) => a.ms - b.ms || a.level - b.level);

  const deduped: Array<{ ms: number; level: number; moneyCopper: number }> = [];
  const seen = new Set<string>();
  for (const pt of rawPoints) {
    const key = `${pt.ms}:${pt.moneyCopper}`;
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    deduped.push(pt);
  }

  const curve: GoldPoint[] = [];
  for (let i = 0; i < deduped.length; i += 1) {
    const curr = deduped[i]!;
    const prev = i > 0 ? deduped[i - 1]! : null;
    const deltaCopper = prev ? curr.moneyCopper - prev.moneyCopper : 0;
    const goldValue = Number((curr.moneyCopper / 10000).toFixed(2));

    let callout: string | undefined;
    if (prev) {
      if (deltaCopper <= -400000) {
        callout = `Major Spend (-${Math.round(Math.abs(deltaCopper) / 10000)}g)`;
      } else if (deltaCopper >= 250000) {
        callout = `Windfall (+${Math.round(deltaCopper / 10000)}g)`;
      } else if (
        prev.moneyCopper >= 20000 &&
        deltaCopper <= -(prev.moneyCopper * 0.5)
      ) {
        callout = `Major Spend (-${Math.round(Math.abs(deltaCopper) / 10000)}g)`;
      }
    }

    curve.push({
      ts: Math.floor(curr.ms / 1000),
      dateLabel: formatDateLabel(curr.ms),
      level: curr.level,
      moneyCopper: curr.moneyCopper,
      goldValue,
      deltaCopper,
      ...(callout !== undefined ? { callout } : {}),
    });
  }

  return curve;
}

function buildZoneBreakdown(
  events: AnalyticsEventInput[],
): ZoneBreakdownEntry[] {
  const sorted = [...events].sort(
    (a, b) => parseIsoMs(a.occurredAt) - parseIsoMs(b.occurredAt),
  );

  const aggregates = new Map<
    string,
    {
      eventCount: number;
      deathCount: number;
      playedMinutes: number;
      wallClockMinutes: number;
      playedSegments: number;
      fallbackSegments: number;
      goldDeltaCopper: number;
    }
  >();

  for (let i = 0; i < sorted.length; i += 1) {
    const ev = sorted[i]!;
    const zone = resolveZoneLabel(ev);
    if (!zone) {
      continue;
    }

    let entry = aggregates.get(zone);
    if (!entry) {
      entry = {
        eventCount: 0,
        deathCount: 0,
        playedMinutes: 0,
        wallClockMinutes: 0,
        playedSegments: 0,
        fallbackSegments: 0,
        goldDeltaCopper: 0,
      };
      aggregates.set(zone, entry);
    }

    entry.eventCount += 1;
    if (ev.eventType === "DEATH") {
      entry.deathCount += 1;
    }

    if (i + 1 < sorted.length) {
      const next = sorted[i + 1]!;
      const currMs = parseIsoMs(ev.occurredAt);
      const nextMs = parseIsoMs(next.occurredAt);

      if (
        ev.playedSeconds !== null &&
        next.playedSeconds !== null &&
        next.playedSeconds >= ev.playedSeconds &&
        next.playedSeconds - ev.playedSeconds <= MAX_PLAYED_ZONE_SEGMENT_SEC
      ) {
        entry.playedMinutes += (next.playedSeconds - ev.playedSeconds) / 60;
        entry.playedSegments += 1;
      } else {
        const gapMinutes = Math.max(0, (nextMs - currMs) / 60000);
        entry.wallClockMinutes += Math.min(90, gapMinutes);
        entry.fallbackSegments += 1;
      }

      const currValidMoney =
        ev.moneyCopper !== null && !(ev.eventType === "LOGOUT" && ev.moneyCopper === 0);
      const nextValidMoney =
        next.moneyCopper !== null && !(next.eventType === "LOGOUT" && next.moneyCopper === 0);
      if (currValidMoney && nextValidMoney) {
        entry.goldDeltaCopper += next.moneyCopper! - ev.moneyCopper!;
      }
    }
  }

  return Array.from(aggregates.entries())
    .map(([zone, agg]) => {
      const timeSource: ZoneTimeSource =
        agg.playedSegments > 0 && agg.fallbackSegments === 0
          ? "played"
          : agg.playedSegments > 0
            ? "mixed"
            : "estimated";

      const roundedPlayed = Math.round(agg.playedMinutes);
      const estimatedMinutes =
        agg.playedSegments > 0
          ? Math.max(1, Math.round(agg.playedMinutes + agg.wallClockMinutes))
          : Math.max(agg.eventCount * 5, Math.round(agg.wallClockMinutes));

      const hours = estimatedMinutes / 60;
      const deathsPerHour =
        agg.deathCount > 0 && hours > 0
          ? Number((agg.deathCount / hours).toFixed(2))
          : 0;
      const goldPerHour =
        estimatedMinutes >= 5
          ? Number(((agg.goldDeltaCopper / 10000) / hours).toFixed(2))
          : null;

      return {
        zone,
        eventCount: agg.eventCount,
        deathCount: agg.deathCount,
        estimatedMinutes,
        playedMinutes: roundedPlayed,
        timeSource,
        deathsPerHour,
        goldDeltaCopper: agg.goldDeltaCopper,
        goldPerHour,
      };
    })
    .sort(
      (a, b) =>
        b.estimatedMinutes - a.estimatedMinutes ||
        b.eventCount - a.eventCount ||
        a.zone.localeCompare(b.zone),
    )
    .slice(0, 10);
}

function buildGoldRates(
  events: AnalyticsEventInput[],
  snapshots: AnalyticsSnapshotInput[],
): GoldRateSummary {
  const points: Array<{
    ms: number;
    level: number;
    playedSeconds: number;
    moneyCopper: number;
  }> = [];

  for (const ev of events) {
    if (ev.playedSeconds === null || ev.moneyCopper === null) continue;
    if (ev.eventType === "LOGOUT" && ev.moneyCopper === 0) continue;
    points.push({
      ms: parseIsoMs(ev.occurredAt),
      level: ev.level,
      playedSeconds: ev.playedSeconds,
      moneyCopper: ev.moneyCopper,
    });
  }

  for (const snap of snapshots) {
    if (snap.playedSeconds === null || snap.moneyCopper === null) continue;
    points.push({
      ms: parseIsoMs(snap.capturedAt),
      level: snap.level,
      playedSeconds: snap.playedSeconds,
      moneyCopper: snap.moneyCopper,
    });
  }

  points.sort(
    (a, b) => a.playedSeconds - b.playedSeconds || a.ms - b.ms || a.level - b.level,
  );

  if (points.length < 2) {
    return {
      trackedPlayedHours: 0,
      netGoldPerHour: null,
      earnedGoldPerHour: null,
      byLevelBracket: [],
    };
  }

  let totalPlayedSec = 0;
  let totalNetCopper = 0;
  let totalEarnedCopper = 0;

  const byBracket = new Map<
    string,
    {
      label: string;
      order: number;
      playedSec: number;
      netCopper: number;
      earnedCopper: number;
    }
  >();

  for (let i = 0; i < points.length - 1; i += 1) {
    const curr = points[i]!;
    const next = points[i + 1]!;
    const deltaPlayed = next.playedSeconds - curr.playedSeconds;
    if (deltaPlayed < 0 || deltaPlayed > MAX_PLAYED_STEP_SEC) {
      continue;
    }

    const deltaCopper = next.moneyCopper - curr.moneyCopper;
    const earnedDelta = deltaCopper > 0 ? deltaCopper : 0;

    totalPlayedSec += deltaPlayed;
    totalNetCopper += deltaCopper;
    totalEarnedCopper += earnedDelta;

    const bracket = getLevelBracket(curr.level);
    let bEntry = byBracket.get(bracket.key);
    if (!bEntry) {
      bEntry = {
        label: bracket.label,
        order: curr.level,
        playedSec: 0,
        netCopper: 0,
        earnedCopper: 0,
      };
      byBracket.set(bracket.key, bEntry);
    }
    bEntry.playedSec += deltaPlayed;
    bEntry.netCopper += deltaCopper;
    bEntry.earnedCopper += earnedDelta;
  }

  const trackedPlayedHours = Number((totalPlayedSec / 3600).toFixed(2));
  const hasSpan = trackedPlayedHours >= MIN_PLAYED_SPAN_HOURS_FOR_RATE;

  const byLevelBracket: GoldRateBracketEntry[] = Array.from(byBracket.entries())
    .sort(([, a], [, b]) => a.order - b.order)
    .map(([bracketKey, b]) => {
      const playedHours = Number((b.playedSec / 3600).toFixed(2));
      const netGold = Number((b.netCopper / 10000).toFixed(2));
      const earnedGold = Number((b.earnedCopper / 10000).toFixed(2));
      const sufficient = playedHours >= MIN_PLAYED_SPAN_HOURS_FOR_RATE;
      return {
        bracketKey,
        label: b.label,
        playedHours,
        netGold,
        earnedGold,
        netGoldPerHour: sufficient ? Number((netGold / playedHours).toFixed(2)) : null,
        earnedGoldPerHour: sufficient ? Number((earnedGold / playedHours).toFixed(2)) : null,
        dataQuality: sufficient ? "played" : "insufficient",
      };
    });

  return {
    trackedPlayedHours,
    netGoldPerHour: hasSpan
      ? Number(((totalNetCopper / 10000) / trackedPlayedHours).toFixed(2))
      : null,
    earnedGoldPerHour: hasSpan
      ? Number(((totalEarnedCopper / 10000) / trackedPlayedHours).toFixed(2))
      : null,
    byLevelBracket,
  };
}

function buildDeathExposure(
  events: AnalyticsEventInput[],
  zoneBreakdown: ZoneBreakdownEntry[],
): DeathExposureSummary {
  const sorted = [...events].sort(
    (a, b) => parseIsoMs(a.occurredAt) - parseIsoMs(b.occurredAt),
  );

  let totalDeaths = 0;
  let totalPlayedSec = 0;

  const bracketMap = new Map<
    string,
    { label: string; order: number; deathCount: number; playedSec: number }
  >();

  for (let i = 0; i < sorted.length; i += 1) {
    const ev = sorted[i]!;
    const bracket = getLevelBracket(ev.level);
    let bEntry = bracketMap.get(bracket.key);
    if (!bEntry) {
      bEntry = {
        label: bracket.label,
        order: ev.level,
        deathCount: 0,
        playedSec: 0,
      };
      bracketMap.set(bracket.key, bEntry);
    }

    if (ev.eventType === "DEATH") {
      totalDeaths += 1;
      bEntry.deathCount += 1;
    }

    if (i + 1 < sorted.length) {
      const next = sorted[i + 1]!;
      if (
        ev.playedSeconds !== null &&
        next.playedSeconds !== null &&
        next.playedSeconds >= ev.playedSeconds &&
        next.playedSeconds - ev.playedSeconds <= MAX_PLAYED_ZONE_SEGMENT_SEC
      ) {
        const delta = next.playedSeconds - ev.playedSeconds;
        bEntry.playedSec += delta;
        totalPlayedSec += delta;
      }
    }
  }

  const totalHours = totalPlayedSec / 3600;
  const overallDeathsPerHour =
    totalDeaths > 0 && totalHours >= MIN_PLAYED_SPAN_HOURS_FOR_RATE
      ? Number((totalDeaths / totalHours).toFixed(2))
      : totalDeaths === 0
        ? 0
        : null;

  const byLevelBracket: DeathBracketEntry[] = Array.from(bracketMap.entries())
    .sort(([, a], [, b]) => a.order - b.order)
    .filter(([, b]) => b.deathCount > 0 || b.playedSec > 0)
    .map(([bracketKey, b]) => {
      const playedHours = Number((b.playedSec / 3600).toFixed(2));
      const deathsPerHour =
        playedHours >= MIN_PLAYED_SPAN_HOURS_FOR_RATE
          ? Number((b.deathCount / playedHours).toFixed(2))
          : null;
      return {
        bracketKey,
        label: b.label,
        deathCount: b.deathCount,
        playedHours,
        deathsPerHour,
      };
    });

  const byZone = zoneBreakdown
    .filter((z) => z.deathCount > 0)
    .sort(
      (a, b) =>
        b.deathsPerHour - a.deathsPerHour ||
        b.deathCount - a.deathCount ||
        a.zone.localeCompare(b.zone),
    )
    .map((z) => ({
      zone: z.zone,
      deathCount: z.deathCount,
      estimatedMinutes: z.estimatedMinutes,
      deathsPerHour: z.deathsPerHour,
      timeSource: z.timeSource,
    }));

  return {
    totalDeaths,
    overallDeathsPerHour,
    byLevelBracket,
    byZone,
  };
}

function buildDataQuality(
  events: AnalyticsEventInput[],
  levelingCurve: LevelingPoint[],
): AnalyticsDataQuality {
  const totalEvents = events.length;
  const eventsWithPlayed = events.filter(
    (e) => e.playedSeconds !== null && Number.isFinite(e.playedSeconds),
  ).length;
  const playedCoveragePct =
    totalEvents > 0 ? Math.round((eventsWithPlayed / totalEvents) * 100) : 0;
  const trackedLevelsCount = levelingCurve.length;
  const hasSparsePlayed =
    totalEvents > 0 && (playedCoveragePct < 50 || trackedLevelsCount < 2);

  let note: string | null = null;
  if (totalEvents === 0) {
    note = "No synced addon events yet — upload SavedVariables or complete a /reload in-game.";
  } else if (hasSparsePlayed) {
    note = `${playedCoveragePct}% of synced events include /played anchors (${trackedLevelsCount} leveled checkpoint${trackedLevelsCount === 1 ? "" : "s"}); zone dwell falls back to bounded wall-clock timestamps where /played is missing.`;
  }

  return {
    totalEvents,
    eventsWithPlayed,
    playedCoveragePct,
    trackedLevelsCount,
    hasSparsePlayed,
    note,
  };
}

/**
 * Computes leveling velocity, gold net-worth curve & gold/hr, /played-first zone
 * dwell breakdown, death exposure, and data-quality metadata from character events/snapshots.
 */
export function buildChronicleAnalytics(
  events: AnalyticsEventInput[],
  snapshots: AnalyticsSnapshotInput[],
): ChronicleAnalytics {
  const levelingCurve = buildLevelingCurve(events, snapshots);
  const goldCurve = buildGoldCurve(events, snapshots);
  const zoneBreakdown = buildZoneBreakdown(events);
  const goldRates = buildGoldRates(events, snapshots);
  const deathExposure = buildDeathExposure(events, zoneBreakdown);
  const dataQuality = buildDataQuality(events, levelingCurve);

  return {
    levelingCurve,
    goldCurve,
    zoneBreakdown,
    goldRates,
    deathExposure,
    dataQuality,
  };
}
