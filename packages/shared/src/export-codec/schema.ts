import { z } from "zod";
import {
  EquipmentSlotSchema,
  EventTypeSchema,
  PartyMemberSchema,
  RegionSchema,
  RulesetInputSchema,
} from "../schemas/sync";

export const EXPORT_PREFIX = "HT1:";
export const MAX_EXPORT_STRING_BYTES = 512 * 1024;
export const MAX_DECOMPRESSED_BYTES = 4 * 1024 * 1024;

export const ExportMetaSchema = z.object({
  schemaVersion: z.number().int().positive().default(2),
  addonVersion: z.string().min(1).optional(),
  region: RegionSchema.default("us"),
  ruleset: RulesetInputSchema.default("Normal"),
  isHardcore: z.boolean().default(false),
  realm: z.string().min(1).optional(),
  name: z.string().min(1),
  firstName: z.string().min(1).optional(),
  surname: z.string().min(1).optional(),
  slug: z.string().min(1).optional(),
  class: z.string().min(1).default("UNKNOWN"),
  race: z.string().min(1).default("UNKNOWN"),
  faction: z.string().min(1).default("Neutral"),
  guild: z.string().min(1).max(100).optional(),
  level: z.number().int().min(1).max(100).default(1),
  played: z.number().int().nonnegative().optional(),
  money: z.number().int().nonnegative().optional(),
});

export const ExportEventSchema = z.object({
  id: z.number().int().nonnegative(),
  ts: z.number().int().nonnegative(),
  type: EventTypeSchema,
  lvl: z.number().int().min(1),
  mapID: z.number().int().nonnegative().optional(),
  x: z.number().min(0).max(100).optional(),
  y: z.number().min(0).max(100).optional(),
  zone: z.string().optional(),
  subzone: z.string().optional(),
  instID: z.number().int().nonnegative().optional(),
  instName: z.string().optional(),
  targetID: z.number().int().nonnegative().optional(),
  itemID: z.number().int().positive().optional(),
  note: z.string().max(400).optional(),
  played: z.number().int().nonnegative().optional(),
  money: z.number().int().nonnegative().optional(),
  party: z.array(PartyMemberSchema).max(40).optional(),
  shotAt: z.number().int().nonnegative().optional(),
  shotHint: z.string().max(120).optional(),
  payload: z.record(z.string(), z.unknown()).optional(),
});

export const ExportSnapshotSchema = z.object({
  id: z.number().int().nonnegative(),
  ts: z.number().int().nonnegative(),
  reason: z.string().min(1).default("LEVEL_UP"),
  lvl: z.number().int().min(1),
  played: z.number().int().nonnegative().optional(),
  money: z.number().int().nonnegative().optional(),
  mapID: z.number().int().nonnegative().optional(),
  x: z.number().min(0).max(100).optional(),
  y: z.number().min(0).max(100).optional(),
  zone: z.string().optional(),
  instID: z.number().int().nonnegative().optional(),
  instName: z.string().optional(),
  equipment: z.record(z.string(), EquipmentSlotSchema).optional(),
});

export const ExportBreadcrumbTupleSchema = z.tuple([
  z.number().int().nonnegative(),
  z.number().min(0).max(100),
  z.number().min(0).max(100),
  z.number().int().nonnegative(),
  z.number().int().min(1),
]);

export const ExportChroniclePayloadSchema = z.object({
  v: z.literal(1).default(1),
  meta: ExportMetaSchema,
  events: z.array(ExportEventSchema).max(3500).default([]),
  snapshots: z.array(ExportSnapshotSchema).max(120).default([]),
  breadcrumbs: z.array(ExportBreadcrumbTupleSchema).max(500).optional(),
});

export type ExportMeta = z.infer<typeof ExportMetaSchema>;
export type ExportEvent = z.infer<typeof ExportEventSchema>;
export type ExportSnapshot = z.infer<typeof ExportSnapshotSchema>;
export type ExportBreadcrumbTuple = z.infer<typeof ExportBreadcrumbTupleSchema>;
export type ExportChroniclePayload = z.infer<typeof ExportChroniclePayloadSchema>;
