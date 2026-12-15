import type { CombatLogSubevent, ParsedCombatLogEvent } from "./types";

const CLEU_LINE_RE =
  /^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\s+(\d{1,2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?([+-]\d{1,2}(?::?\d{2})?)?\s+([A-Z0-9_]+),(.*)$/;

export interface ParseCombatLogOptions {
  referenceYear?: number;
  utcOffsetMinutes?: number;
}

const SUPPORTED_SUBEVENTS = new Set<string>([
  "SWING_DAMAGE",
  "RANGE_DAMAGE",
  "SPELL_DAMAGE",
  "SPELL_PERIODIC_DAMAGE",
  "SPELL_HEAL",
  "SPELL_PERIODIC_HEAL",
  "ENVIRONMENTAL_DAMAGE",
  "UNIT_DIED",
  "ENCOUNTER_START",
  "ENCOUNTER_END",
]);

/**
 * Splits comma-separated CLEU arguments while respecting quoted strings
 * containing commas and escaped quotes (`\"` or `""`).
 */
export function splitCleuFields(raw: string): string[] {
  const fields: string[] = [];
  let current = "";
  let inQuotes = false;
  let i = 0;

  while (i < raw.length) {
    const ch = raw[i]!;

    if (inQuotes) {
      if (ch === "\\" && i + 1 < raw.length && raw[i + 1] === '"') {
        current += '"';
        i += 2;
        continue;
      }
      if (ch === '"') {
        if (i + 1 < raw.length && raw[i + 1] === '"') {
          current += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
        i += 1;
        continue;
      }
      current += ch;
      i += 1;
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
      i += 1;
      continue;
    }

    if (ch === ",") {
      fields.push(current);
      current = "";
      i += 1;
      continue;
    }

    current += ch;
    i += 1;
  }

  fields.push(current);
  return fields;
}

function parseIntSafe(value: string | undefined, fallback = 0): number {
  if (!value || value === "nil") {
    return fallback;
  }
  const trimmed = value.trim();
  if (trimmed.startsWith("0x") || trimmed.startsWith("0X")) {
    const parsed = Number.parseInt(trimmed, 16);
    return Number.isFinite(parsed) ? parsed : fallback;
  }
  const parsed = Number.parseInt(trimmed, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function parseBoolFlag(value: string | undefined): boolean {
  if (!value) {
    return false;
  }
  const trimmed = value.trim().toLowerCase();
  return trimmed === "1" || trimmed === "true";
}

function isLikelyGuidOrEmpty(value: string | undefined): boolean {
  if (!value) {
    return false;
  }
  return (
    value === "0000000000000000" ||
    value.includes("-") ||
    value === "nil"
  );
}

/**
 * Determines the length of WoW's Advanced Combat Logging block (16 or 17 fields)
 * when `fields[startIdx]` is the `infoGUID` rather than a numeric amount.
 */
function detectAdvancedBlockLength(
  fields: string[],
  startIdx: number,
  expectedTailCount: number,
): number {
  if (!isLikelyGuidOrEmpty(fields[startIdx])) {
    return 0;
  }

  // Advanced block is 17 fields when `absorb` is included (position 15 is float `facing`, 16 is int `level`),
  // or 16 fields in older builds (position 14 is float `facing`, 15 is int `level`).
  const remaining = fields.length - startIdx;
  if (remaining >= 17 + expectedTailCount - 1) {
    const pos15 = fields[startIdx + 15];
    if (pos15 && pos15.includes(".")) {
      return 17;
    }
    return 16;
  }
  if (remaining >= 16 + expectedTailCount - 1) {
    return 16;
  }
  return 0;
}

function parseInlineUtcOffsetMinutes(tzOffsetRaw: string | undefined): number | null {
  if (!tzOffsetRaw) {
    return null;
  }
  const match = /^([+-])(\d{1,2})(?::?(\d{2}))?$/.exec(tzOffsetRaw.trim());
  if (!match) {
    return null;
  }
  const sign = match[1] === "-" ? -1 : 1;
  const hours = Number.parseInt(match[2]!, 10);
  const mins = match[3] ? Number.parseInt(match[3], 10) : 0;
  if (!Number.isFinite(hours) || !Number.isFinite(mins) || hours > 14 || mins >= 60) {
    return null;
  }
  return sign * (hours * 60 + mins);
}

function parseCleuTimestampMs(
  month: number,
  day: number,
  yearRaw: string | undefined,
  hour: number,
  minute: number,
  second: number,
  millis: number,
  tzOffsetRaw: string | undefined,
  options: ParseCombatLogOptions,
): number {
  let year = options.referenceYear ?? new Date().getFullYear();
  if (yearRaw) {
    const parsedYear = Number.parseInt(yearRaw, 10);
    year = yearRaw.length === 2 ? 2000 + parsedYear : parsedYear;
  }

  const inlineOffsetMinutes = parseInlineUtcOffsetMinutes(tzOffsetRaw);
  const explicitOffsetMinutes =
    inlineOffsetMinutes !== null
      ? inlineOffsetMinutes
      : typeof options.utcOffsetMinutes === "number" &&
          Number.isFinite(options.utcOffsetMinutes)
        ? options.utcOffsetMinutes
        : null;

  if (explicitOffsetMinutes !== null) {
    return (
      Date.UTC(year, month - 1, day, hour, minute, second, millis) -
      explicitOffsetMinutes * 60_000
    );
  }

  // WoW combat logs without an inline timezone offset record local wall-clock time.
  return new Date(year, month - 1, day, hour, minute, second, millis).getTime();
}

/**
 * Parses a single WoW Classic / Forever CLEU line.
 * Returns `null` for blank lines or unsupported subevents.
 */
export function parseCombatLogLine(
  line: string,
  optionsOrYear?: number | ParseCombatLogOptions,
): ParsedCombatLogEvent | null {
  const trimmed = line.trim();
  if (!trimmed) {
    return null;
  }

  const match = CLEU_LINE_RE.exec(trimmed);
  if (!match) {
    return null;
  }

  const options: ParseCombatLogOptions =
    typeof optionsOrYear === "number"
      ? { referenceYear: optionsOrYear }
      : (optionsOrYear ?? {});

  const month = Number.parseInt(match[1]!, 10);
  const day = Number.parseInt(match[2]!, 10);
  const yearRaw = match[3];
  const hour = Number.parseInt(match[4]!, 10);
  const minute = Number.parseInt(match[5]!, 10);
  const second = Number.parseInt(match[6]!, 10);
  const millisRaw = match[7] ?? "0";
  const millis = Number.parseInt(millisRaw.padEnd(3, "0").slice(0, 3), 10);
  const tzOffsetRaw = match[8];
  const subevent = match[9]! as CombatLogSubevent;

  if (!SUPPORTED_SUBEVENTS.has(subevent)) {
    return null;
  }

  const timestampMs = parseCleuTimestampMs(
    month,
    day,
    yearRaw,
    hour,
    minute,
    second,
    millis,
    tzOffsetRaw,
    options,
  );
  const timestampStr = `${month}/${day} ${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:${String(second).padStart(2, "0")}.${String(millis).padStart(3, "0")}`;

  const fields = splitCleuFields(match[10]!);

  if (subevent === "ENCOUNTER_START") {
    if (fields.length < 4) {
      return null;
    }
    return {
      kind: "encounter_start",
      timestampStr,
      timestampMs,
      subevent,
      encounterId: parseIntSafe(fields[0]),
      encounterName: fields[1] || "Unknown Encounter",
      difficultyId: parseIntSafe(fields[2]),
      groupSize: parseIntSafe(fields[3]),
    };
  }

  if (subevent === "ENCOUNTER_END") {
    if (fields.length < 5) {
      return null;
    }
    return {
      kind: "encounter_end",
      timestampStr,
      timestampMs,
      subevent,
      encounterId: parseIntSafe(fields[0]),
      encounterName: fields[1] || "Unknown Encounter",
      difficultyId: parseIntSafe(fields[2]),
      groupSize: parseIntSafe(fields[3]),
      success: parseBoolFlag(fields[4]),
    };
  }

  if (fields.length < 8) {
    return null;
  }

  const header = {
    sourceGuid: fields[0]!,
    sourceName: fields[1] || "Unknown",
    sourceFlags: parseIntSafe(fields[2]),
    sourceRaidFlags: parseIntSafe(fields[3]),
    destGuid: fields[4]!,
    destName: fields[5] || "Unknown",
    destFlags: parseIntSafe(fields[6]),
    destRaidFlags: parseIntSafe(fields[7]),
  };

  if (subevent === "UNIT_DIED") {
    return {
      kind: "unit_died",
      timestampStr,
      timestampMs,
      subevent,
      ...header,
    };
  }

  if (subevent === "SWING_DAMAGE") {
    const advLen = detectAdvancedBlockLength(fields, 8, 10);
    const dmgIdx = 8 + advLen;
    if (fields.length <= dmgIdx + 1) {
      return null;
    }
    return {
      kind: "damage",
      timestampStr,
      timestampMs,
      subevent,
      ...header,
      spellId: null,
      spellName: "Melee",
      amount: Math.max(0, parseIntSafe(fields[dmgIdx])),
      overkill: Math.max(0, parseIntSafe(fields[dmgIdx + 1], -1)),
      critical: parseBoolFlag(fields[dmgIdx + 6]),
    };
  }

  if (subevent === "ENVIRONMENTAL_DAMAGE") {
    const advLen = detectAdvancedBlockLength(fields, 8, 11);
    const envIdx = 8 + advLen;
    if (fields.length <= envIdx + 2) {
      return null;
    }
    return {
      kind: "damage",
      timestampStr,
      timestampMs,
      subevent,
      ...header,
      spellId: null,
      spellName: fields[envIdx] || "Environment",
      amount: Math.max(0, parseIntSafe(fields[envIdx + 1])),
      overkill: Math.max(0, parseIntSafe(fields[envIdx + 2], -1)),
      critical: parseBoolFlag(fields[envIdx + 7]),
    };
  }

  // Remaining events share the 3-field spell prefix: [spellId, spellName, spellSchool]
  if (fields.length < 11) {
    return null;
  }

  const spellId = parseIntSafe(fields[8]);
  const spellName = fields[9] || "Unknown Spell";

  if (
    subevent === "RANGE_DAMAGE" ||
    subevent === "SPELL_DAMAGE" ||
    subevent === "SPELL_PERIODIC_DAMAGE"
  ) {
    const advLen = detectAdvancedBlockLength(fields, 11, 10);
    const dmgIdx = 11 + advLen;
    if (fields.length <= dmgIdx + 1) {
      return null;
    }
    return {
      kind: "damage",
      timestampStr,
      timestampMs,
      subevent,
      ...header,
      spellId,
      spellName,
      amount: Math.max(0, parseIntSafe(fields[dmgIdx])),
      overkill: Math.max(0, parseIntSafe(fields[dmgIdx + 1], -1)),
      critical: parseBoolFlag(fields[dmgIdx + 6]),
    };
  }

  // SPELL_HEAL / SPELL_PERIODIC_HEAL
  const advLen = detectAdvancedBlockLength(fields, 11, 4);
  const healIdx = 11 + advLen;
  if (fields.length <= healIdx + 1) {
    return null;
  }
  const amount = Math.max(0, parseIntSafe(fields[healIdx]));
  const overhealing = Math.max(0, parseIntSafe(fields[healIdx + 1]));
  const effectiveHealing = Math.max(0, amount - overhealing);

  return {
    kind: "heal",
    timestampStr,
    timestampMs,
    subevent,
    ...header,
    spellId,
    spellName,
    amount,
    overhealing,
    effectiveHealing,
    critical: parseBoolFlag(fields[healIdx + 3]),
  };
}
