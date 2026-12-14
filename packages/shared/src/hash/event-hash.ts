import { createHash } from "node:crypto";
import type { EventType } from "../types/domain";

export interface EventHashInput {
  characterKey: string;
  type: EventType | (string & {});
  ts: number;
  seq?: number | null;
  level: number;
  mapId?: number | null;
  instanceId?: number | null;
  x?: number | null;
  y?: number | null;
  payload?: Record<string, unknown> | null;
}

/**
 * Deterministic JSON serialization with recursively sorted object keys.
 */
export function canonicalStringify(value: unknown): string {
  if (value === null || value === undefined) {
    return "null";
  }

  if (typeof value === "bigint") {
    return JSON.stringify(value.toString());
  }

  if (typeof value !== "object") {
    return JSON.stringify(value) ?? "null";
  }

  if (value instanceof Date) {
    return JSON.stringify(value.toISOString());
  }

  if (Array.isArray(value)) {
    const serializedItems = value.map((item) => canonicalStringify(item));
    return `[${serializedItems.join(",")}]`;
  }

  const record = value as Record<string, unknown>;
  const sortedKeys = Object.keys(record).sort();
  const entries: string[] = [];

  for (const key of sortedKeys) {
    const propValue = record[key];
    if (propValue === undefined) {
      continue;
    }
    entries.push(`${JSON.stringify(key)}:${canonicalStringify(propValue)}`);
  }

  return `{${entries.join(",")}}`;
}

/**
 * Builds the canonical pipe-delimited string for idempotent event hashing:
 * `characterKey|type|ts|seq|level|locationId|x|y|canonicalPayload`
 */
export function buildCanonicalEventInput(input: EventHashInput): string {
  const seq = input.seq ?? 0;
  const locationId = input.mapId ?? input.instanceId ?? 0;
  const x = input.x ?? 0;
  const y = input.y ?? 0;
  const canonicalPayload = canonicalStringify(input.payload ?? {});

  return [
    input.characterKey,
    input.type,
    input.ts,
    seq,
    input.level,
    locationId,
    x,
    y,
    canonicalPayload,
  ].join("|");
}

/**
 * Computes a deterministic SHA-256 hex digest for an event or snapshot.
 */
export function computeEventHash(input: EventHashInput): string {
  const canonical = buildCanonicalEventInput(input);
  return createHash("sha256").update(canonical).digest("hex");
}
