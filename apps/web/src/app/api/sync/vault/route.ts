import { NextResponse } from "next/server";
import { AccountVaultBatchSchema } from "@hearth-and-trail/shared";
import { getDb } from "@/db";
import { requireSyncAuth } from "@/lib/auth/resolve-request-user";
import { handleApiError, parseJsonBody } from "@/lib/http/api-helpers";
import { scheduleStaticItemHydration } from "@/lib/sync/schedule-hydration";
import {
  createDrizzleVaultIngestStore,
  ingestAccountVaultPayload,
} from "@/lib/vault/ingest-vault";

export async function POST(request: Request) {
  try {
    const user = await requireSyncAuth(request);
    const parsed = await parseJsonBody(
      request,
      AccountVaultBatchSchema,
      "Invalid Account Vault payload.",
    );
    if (!parsed.ok) return parsed.response;

    const db = getDb();
    const store = createDrizzleVaultIngestStore(db);
    const result = await ingestAccountVaultPayload({
      store,
      userId: user.userId,
      payload: parsed.data,
      hydrateItems: async (region, itemIds) => {
        scheduleStaticItemHydration(region, itemIds);
      },
    });

    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err, "Account Vault ingestion failed.");
  }
}
