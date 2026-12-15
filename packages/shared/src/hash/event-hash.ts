import { createHash } from "node:crypto";
import {
  buildCanonicalEventInput,
  buildCanonicalSnapshotInput,
  buildCanonicalVaultSnapshotInput,
  type EventHashInput,
  type SnapshotHashInput,
  type VaultSnapshotHashInput,
} from "./canonical";

export * from "./canonical";

/**
 * Computes a deterministic SHA-256 hex digest for a journey event.
 */
export function computeEventHash(input: EventHashInput): string {
  const canonical = buildCanonicalEventInput(input);
  return createHash("sha256").update(canonical).digest("hex");
}

/**
 * Computes a deterministic SHA-256 hex digest for a character snapshot.
 */
export function computeSnapshotHash(input: SnapshotHashInput): string {
  const canonical = buildCanonicalSnapshotInput(input);
  return createHash("sha256").update(canonical).digest("hex");
}

/**
 * Computes a deterministic SHA-256 hex digest for an Account Vault inventory snapshot.
 */
export function computeVaultSnapshotHash(input: VaultSnapshotHashInput): string {
  const canonical = buildCanonicalVaultSnapshotInput(input);
  return createHash("sha256").update(canonical).digest("hex");
}
