import type {
  EquipmentSlot,
  TalentSummary,
  VaultCollections,
  VaultContainer,
  VaultItem,
} from "../schemas/sync";
import type { EventType, SnapshotReason } from "../types/domain";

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

export interface SnapshotHashInput {
  characterKey: string;
  reason: SnapshotReason | (string & {});
  ts: number;
  seq?: number | null;
  level: number;
  mapId?: number | null;
  zone?: string | null;
  equipment?: Record<string, EquipmentSlot> | null;
  talents?: TalentSummary | null;
}

export interface VaultSnapshotHashInput {
  characterKey: string;
  bagsTotalSlots: number;
  bagsUsedSlots: number;
  bankTotalSlots: number;
  bankUsedSlots: number;
  bankCapturedAt?: number | null;
  containers: VaultContainer[];
  items: VaultItem[];
  collections?: VaultCollections | null;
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
 * Builds the canonical pipe-delimited string for idempotent snapshot hashing.
 */
export function buildCanonicalSnapshotInput(input: SnapshotHashInput): string {
  return [
    "snapshot",
    input.characterKey,
    input.reason,
    input.ts,
    input.seq ?? 0,
    input.level,
    input.mapId ?? 0,
    input.zone ?? "",
    canonicalStringify(input.equipment ?? {}),
    canonicalStringify(input.talents ?? null),
  ].join("|");
}

/**
 * Builds the canonical pipe-delimited string for deduplicating owner-only
 * `character_inventory_snapshots` (intentionally excluding `capturedAt` so
 * re-syncing unchanged bags/bank does not insert duplicate inventory rows).
 */
export function buildCanonicalVaultSnapshotInput(input: VaultSnapshotHashInput): string {
  const sortedContainers = [...input.containers].sort((a, b) => {
    if (a.scope !== b.scope) return a.scope.localeCompare(b.scope);
    return a.bagId - b.bagId;
  });
  const sortedItems = [...input.items].sort((a, b) => {
    if (a.container !== b.container) return a.container.localeCompare(b.container);
    if (a.bagId !== b.bagId) return a.bagId - b.bagId;
    if (a.slotId !== b.slotId) return a.slotId - b.slotId;
    return a.itemId - b.itemId;
  });

  return [
    "vault_inventory",
    input.characterKey,
    input.bagsTotalSlots,
    input.bagsUsedSlots,
    input.bankTotalSlots,
    input.bankUsedSlots,
    input.bankCapturedAt ?? 0,
    canonicalStringify(sortedContainers),
    canonicalStringify(sortedItems),
    canonicalStringify(input.collections ?? {}),
  ].join("|");
}

export * from "./chronicle-extras";
