import type { VaultReputationEntryDto } from "./types";

/**
 * Standard Classic/Forever total reputation required to advance OUT of each standing tier:
 * 1=Hated, 2=Hostile, 3=Unfriendly, 4=Neutral, 5=Friendly, 6=Honored, 7=Revered, 8=Exalted.
 */
const STANDING_CUMULATIVE_START: Record<number, number> = {
  1: 0,
  2: 36_000,
  3: 39_000,
  4: 42_000,
  5: 45_000,
  6: 51_000,
  7: 63_000,
  8: 84_000,
};

const EXALTED_TOTAL = 84_000;

export function toAbsoluteReputation(entry: {
  standingId: number;
  currentValue: number;
}): number {
  if (entry.standingId >= 8) {
    return EXALTED_TOTAL;
  }
  const base = STANDING_CUMULATIVE_START[entry.standingId] ?? STANDING_CUMULATIVE_START[4]!;
  return base + Math.max(0, entry.currentValue);
}

export interface ReputationExaltedEta {
  repPerDay: number;
  remainingToExalted: number;
  estimatedDays: number;
}

/**
 * Computes reputation velocity and estimated days until Exalted from chronological snapshots.
 * Returns `null` when already Exalted, fewer than 2 snapshots exist, or velocity <= 0.
 */
export function computeReputationExaltedEta(
  history: readonly VaultReputationEntryDto[],
): ReputationExaltedEta | null {
  if (history.length < 2) {
    return null;
  }

  const sorted = [...history].sort(
    (a, b) => (Date.parse(a.capturedAt) || 0) - (Date.parse(b.capturedAt) || 0),
  );
  const first = sorted[0]!;
  const last = sorted[sorted.length - 1]!;

  if (last.standingId >= 8) {
    return null;
  }

  const elapsedMs = (Date.parse(last.capturedAt) || 0) - (Date.parse(first.capturedAt) || 0);
  const elapsedDays = elapsedMs / (24 * 3600 * 1000);
  if (!Number.isFinite(elapsedDays) || elapsedDays < 0.05) {
    return null;
  }

  const gained = toAbsoluteReputation(last) - toAbsoluteReputation(first);
  if (gained <= 0) {
    return null;
  }

  const remainingToExalted = Math.max(0, EXALTED_TOTAL - toAbsoluteReputation(last));
  if (remainingToExalted === 0) {
    return null;
  }

  const repPerDay = Math.round(gained / elapsedDays);
  if (repPerDay <= 0) {
    return null;
  }

  const estimatedDays = Math.max(1, Math.ceil(remainingToExalted / repPerDay));
  return {
    repPerDay,
    remainingToExalted,
    estimatedDays,
  };
}
