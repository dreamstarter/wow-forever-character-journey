export interface ChronicleVisibilityRecord {
  userId: string;
  isPublic: boolean;
  bnetVerifiedOwner: boolean;
}

export type ChronicleAccessResult =
  | { allowed: true; isOwner: boolean }
  | { allowed: false; isOwner: false };

/**
 * Evaluates whether a viewer may access a character via canonical `/c/[region]/[slug]`.
 * - The owning user may always view their own character.
 * - Spectators (anonymous or non-owners) require BOTH `isPublic` AND `bnetVerifiedOwner`.
 */
export function canViewCanonicalChronicle(
  record: ChronicleVisibilityRecord,
  viewerUserId: string | null,
): ChronicleAccessResult {
  if (viewerUserId && record.userId === viewerUserId) {
    return { allowed: true, isOwner: true };
  }
  if (record.isPublic && record.bnetVerifiedOwner) {
    return { allowed: true, isOwner: false };
  }
  return { allowed: false, isOwner: false };
}

/**
 * Evaluates whether a viewer may access a character via `/c/s/[share_id]`.
 * - The owning user may always view their own character.
 * - Spectators require `isPublic = true` (verification not required for share_id links).
 */
export function canViewShareChronicle(
  record: ChronicleVisibilityRecord,
  viewerUserId: string | null,
): ChronicleAccessResult {
  if (viewerUserId && record.userId === viewerUserId) {
    return { allowed: true, isOwner: true };
  }
  if (record.isPublic) {
    return { allowed: true, isOwner: false };
  }
  return { allowed: false, isOwner: false };
}
