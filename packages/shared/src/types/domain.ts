import type { z } from "zod";
import type {
  EventTypeSchema,
  HardcoreStatusSchema,
  RegionSchema,
  RulesetSlugSchema,
  SnapshotReasonSchema,
} from "../schemas/sync";

export type Region = z.infer<typeof RegionSchema>;
export type RulesetSlug = z.infer<typeof RulesetSlugSchema>;
export type HardcoreStatus = z.infer<typeof HardcoreStatusSchema>;
export type EventType = z.infer<typeof EventTypeSchema>;
export type SnapshotReason = z.infer<typeof SnapshotReasonSchema>;
export type SnapshotSource = "addon" | "blizzard_api";
