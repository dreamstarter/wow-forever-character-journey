import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { requireSyncAuth } from "@/lib/auth/resolve-request-user";
import { handleApiError, parseJsonBody } from "@/lib/http/api-helpers";
import {
  createDrizzleSyncIngestStore,
  ingestSyncPayload,
  SyncEventsRequestSchema,
} from "@/lib/sync/ingest-service";
import { scheduleStaticItemHydration } from "@/lib/sync/schedule-hydration";

export async function POST(request: Request) {
  try {
    const user = await requireSyncAuth(request);
    const parsed = await parseJsonBody(
      request,
      SyncEventsRequestSchema,
      "Invalid sync payload.",
    );
    if (!parsed.ok) return parsed.response;

    const db = getDb();
    const store = createDrizzleSyncIngestStore(db);
    const result = await ingestSyncPayload({
      store,
      userId: user.userId,
      payload: parsed.data,
      hydrateItems: async (region, itemIds) => {
        scheduleStaticItemHydration(region, itemIds);
      },
    });

    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err, "Sync ingestion failed.");
  }
}
