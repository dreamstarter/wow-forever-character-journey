import { after } from "next/server";
import type { Region } from "@hearth-and-trail/shared";
import { hydrateStaticItems } from "@/lib/battlenet/hydration";

/**
 * Deduplicates positive integer item IDs and schedules non-blocking Battle.net static item
 * hydration via Next.js `after()` when running inside a request context.
 */
export function scheduleStaticItemHydration(
  region: Region,
  itemIds: Iterable<number>,
): void {
  const unique = Array.from(
    new Set([...itemIds].filter((id) => Number.isInteger(id) && id > 0)),
  );
  if (unique.length === 0) return;

  try {
    after(() => {
      void hydrateStaticItems(region, unique).catch(() => undefined);
    });
  } catch {
    void hydrateStaticItems(region, unique).catch(() => undefined);
  }
}
