import { and, eq, type SQL } from "drizzle-orm";
import { schema } from "@/db";

/**
 * Server-only Drizzle predicate for characters opted into public directories.
 * Never import this module from `"use client"` components.
 */
export function publicDirectoryCharacterWhere(): SQL {
  return and(
    eq(schema.characters.isPublic, true),
    eq(schema.characters.allowDirectoryListing, true),
  )!;
}
