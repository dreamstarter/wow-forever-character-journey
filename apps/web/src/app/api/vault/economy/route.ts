import { NextResponse } from "next/server";
import { requireSessionUser, UnauthorizedError } from "@/lib/auth/resolve-request-user";
import { getUserEntitlements } from "@/lib/billing/entitlements";
import { loadAccountEconomy } from "@/lib/vault/load-economy";

export async function GET() {
  try {
    const user = await requireSessionUser();
    const entitlements = await getUserEntitlements(user.userId).catch(() => null);
    const payload = await loadAccountEconomy(user.userId, entitlements?.isSoloPro ?? false);
    return NextResponse.json(payload, {
      headers: {
        "Cache-Control": "private, no-store",
      },
    });
  } catch (err) {
    if (err instanceof UnauthorizedError) {
      return NextResponse.json({ error: err.message }, { status: 401 });
    }
    return NextResponse.json(
      {
        error: "Failed to load Account Economy Ledger.",
        detail: err instanceof Error ? err.message : String(err),
      },
      { status: 500 },
    );
  }
}
