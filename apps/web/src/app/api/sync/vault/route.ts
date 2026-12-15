import { after, NextResponse } from "next/server";
import { AccountVaultBatchSchema } from "@hearth-and-trail/shared";
import { getDb } from "@/db";
import { requireSyncAuth, UnauthorizedError } from "@/lib/auth/resolve-request-user";
import { hydrateStaticItems } from "@/lib/battlenet/hydration";
import {
  createDrizzleVaultIngestStore,
  ingestAccountVaultPayload,
} from "@/lib/vault/ingest-vault";

export async function POST(request: Request) {
  try {
    const user = await requireSyncAuth(request);
    const body = await request.json().catch(() => null);
    const parsed = AccountVaultBatchSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid Account Vault payload.", issues: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const db = getDb();
    const store = createDrizzleVaultIngestStore(db);
    const result = await ingestAccountVaultPayload({
      store,
      userId: user.userId,
      payload: parsed.data,
      hydrateItems: async (region, itemIds) => {
        try {
          after(() => {
            void hydrateStaticItems(region, itemIds).catch(() => undefined);
          });
        } catch {
          void hydrateStaticItems(region, itemIds).catch(() => undefined);
        }
      },
    });

    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof UnauthorizedError) {
      return NextResponse.json({ error: err.message }, { status: 401 });
    }
    return NextResponse.json(
      {
        error: "Account Vault ingestion failed.",
        detail: err instanceof Error ? err.message : String(err),
      },
      { status: 500 },
    );
  }
}
