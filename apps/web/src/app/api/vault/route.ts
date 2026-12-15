import { NextResponse } from "next/server";
import { requireSessionUser, UnauthorizedError } from "@/lib/auth/resolve-request-user";
import { loadAccountVault } from "@/lib/vault/load-vault";

export async function GET() {
  try {
    const user = await requireSessionUser();
    const payload = await loadAccountVault(user.userId);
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
        error: "Failed to load Account Vault.",
        detail: err instanceof Error ? err.message : String(err),
      },
      { status: 500 },
    );
  }
}
