import { z } from "zod";
import type { CompareNormalizeMode } from "./compare";

export const CompareNormalizeModeSchema = z.enum([
  "none",
  "class",
  "ruleset",
  "class_ruleset",
]);

export const ComparePresetCreateSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Preset name is required.")
    .max(80, "Preset name must be 80 characters or fewer."),
  characterIds: z
    .array(z.string().uuid("Each character ID must be a valid UUID."))
    .min(1, "Select at least 1 character.")
    .max(6, "You can compare up to 6 characters."),
  normalizeMode: CompareNormalizeModeSchema.default("none"),
  showCohortMedian: z.boolean().default(true),
});

export interface ComparePresetDto {
  id: string;
  name: string;
  characterIds: string[];
  normalizeMode: CompareNormalizeMode;
  showCohortMedian: boolean;
  createdAt: string;
  updatedAt: string;
  localOnly?: boolean;
}
