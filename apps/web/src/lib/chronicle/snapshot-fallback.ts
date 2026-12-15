import type { ChronicleSnapshotDto } from "./types";

/**
 * Returns true if a snapshot contains at least one equipped item slot.
 */
export function hasEquippedGear(
  snapshot: ChronicleSnapshotDto | null | undefined,
): boolean {
  if (!snapshot || !snapshot.equipment) return false;
  return Object.keys(snapshot.equipment).length > 0;
}

/**
 * Picks the default Time Machine index when opening a Chronicle:
 * prefers the newest snapshot with equipped gear so teardown-empty
 * `LOGOUT` snapshots never greet the player with an empty Paper-Doll.
 */
export function findDefaultSnapshotIndex(
  snapshots: ChronicleSnapshotDto[],
): number {
  if (snapshots.length === 0) return 0;
  for (let i = snapshots.length - 1; i >= 0; i -= 1) {
    if (hasEquippedGear(snapshots[i])) {
      return i;
    }
  }
  return snapshots.length - 1;
}

/**
 * Resolves the equipment snapshot to render on the Paper-Doll when the active
 * Time Machine snapshot was captured empty (e.g. during WoW `PLAYER_LOGOUT` teardown).
 * Searches backwards first, then forwards, for the nearest populated snapshot.
 */
export function findNearestPopulatedEquipmentSnapshot(
  snapshots: ChronicleSnapshotDto[],
  activeIndex: number,
): { snapshot: ChronicleSnapshotDto | null; isFallback: boolean } {
  if (snapshots.length === 0) {
    return { snapshot: null, isFallback: false };
  }

  const clamped = Math.min(Math.max(activeIndex, 0), snapshots.length - 1);
  const current = snapshots[clamped] ?? null;

  if (hasEquippedGear(current)) {
    return { snapshot: current, isFallback: false };
  }

  for (let i = clamped - 1; i >= 0; i -= 1) {
    if (hasEquippedGear(snapshots[i])) {
      return { snapshot: snapshots[i]!, isFallback: true };
    }
  }

  for (let i = clamped + 1; i < snapshots.length; i += 1) {
    if (hasEquippedGear(snapshots[i])) {
      return { snapshot: snapshots[i]!, isFallback: true };
    }
  }

  return { snapshot: current, isFallback: false };
}

/**
 * Resolves the nearest preceding snapshot with populated equipment relative to
 * a given equipment snapshot ID, skipping empty teardown snapshots so diff
 * labels don't spuriously mark every slot as "Newly Equipped".
 */
export function findPreviousPopulatedEquipmentSnapshot(
  snapshots: ChronicleSnapshotDto[],
  equipmentSnapshotId: string | null,
): ChronicleSnapshotDto | null {
  if (!equipmentSnapshotId || snapshots.length === 0) {
    return null;
  }

  const idx = snapshots.findIndex((s) => s.id === equipmentSnapshotId);
  if (idx <= 0) {
    return null;
  }

  for (let i = idx - 1; i >= 0; i -= 1) {
    if (hasEquippedGear(snapshots[i])) {
      return snapshots[i]!;
    }
  }

  return null;
}

/**
 * Resolves display treasury copper for a snapshot, ignoring WoW `PLAYER_LOGOUT`
 * teardown `0c` glitches when a prior snapshot or character balance is available.
 */
export function resolveSnapshotMoneyCopper(
  snapshot: ChronicleSnapshotDto | null | undefined,
  fallbackSnapshot: ChronicleSnapshotDto | null | undefined,
  characterMoneyCopper: number,
): number {
  if (snapshot) {
    const isLogoutZero = snapshot.reason === "LOGOUT" && snapshot.moneyCopper === 0;
    if (snapshot.moneyCopper !== null && !isLogoutZero) {
      return snapshot.moneyCopper;
    }
  }

  if (
    fallbackSnapshot &&
    fallbackSnapshot.moneyCopper !== null &&
    fallbackSnapshot.moneyCopper > 0
  ) {
    return fallbackSnapshot.moneyCopper;
  }

  return Math.max(0, characterMoneyCopper);
}
