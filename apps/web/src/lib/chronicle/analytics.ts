export interface AnalyticsEventInput {
  eventType: string;
  occurredAt: string;
  level: number;
  playedSeconds: number | null;
  moneyCopper: number | null;
  zoneName: string | null;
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

export interface ZoneBreakdownEntry {
  zone: string;
  eventCount: number;
  deathCount: number;
  estimatedMinutes: number;
}

export interface ChronicleAnalytics {
  levelingCurve: LevelingPoint[];
  goldCurve: GoldPoint[];
  zoneBreakdown: ZoneBreakdownEntry[];
}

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

function buildLevelingCurve(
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
    { eventCount: number; deathCount: number; gapMinutes: number }
  >();

  for (let i = 0; i < sorted.length; i += 1) {
    const ev = sorted[i]!;
    const zone = ev.zoneName?.trim();
    if (!zone) {
      continue;
    }

    let entry = aggregates.get(zone);
    if (!entry) {
      entry = { eventCount: 0, deathCount: 0, gapMinutes: 0 };
      aggregates.set(zone, entry);
    }

    entry.eventCount += 1;
    if (ev.eventType === "DEATH") {
      entry.deathCount += 1;
    }

    if (i + 1 < sorted.length) {
      const currMs = parseIsoMs(ev.occurredAt);
      const nextMs = parseIsoMs(sorted[i + 1]!.occurredAt);
      const gapMinutes = Math.max(0, (nextMs - currMs) / 60000);
      entry.gapMinutes += Math.min(90, gapMinutes);
    }
  }

  return Array.from(aggregates.entries())
    .map(([zone, agg]) => ({
      zone,
      eventCount: agg.eventCount,
      deathCount: agg.deathCount,
      estimatedMinutes: Math.max(
        agg.eventCount * 5,
        Math.round(agg.gapMinutes),
      ),
    }))
    .sort(
      (a, b) =>
        b.estimatedMinutes - a.estimatedMinutes ||
        b.eventCount - a.eventCount ||
        a.zone.localeCompare(b.zone),
    )
    .slice(0, 10);
}

/**
 * Computes leveling velocity, gold net-worth curve with spend/windfall callouts,
 * and top-10 zone breakdown from character journey events and snapshots.
 */
export function buildChronicleAnalytics(
  events: AnalyticsEventInput[],
  snapshots: AnalyticsSnapshotInput[],
): ChronicleAnalytics {
  return {
    levelingCurve: buildLevelingCurve(events, snapshots),
    goldCurve: buildGoldCurve(events, snapshots),
    zoneBreakdown: buildZoneBreakdown(events),
  };
}
