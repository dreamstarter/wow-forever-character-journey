import { NextResponse } from "next/server";
import { requireSessionUser, UnauthorizedError } from "@/lib/auth/resolve-request-user";
import { getUserEntitlements } from "@/lib/billing/entitlements";
import { isStripeConfigured } from "@/lib/env";

export async function GET() {
  try {
    const user = await requireSessionUser();
    const entitlements = await getUserEntitlements(user.userId);
    return NextResponse.json({
      ...entitlements,
      stripeConfigured: isStripeConfigured(),
    });
  } catch (err) {
    if (err instanceof UnauthorizedError) {
      return NextResponse.json({ error: err.message }, { status: 401 });
    }
    return NextResponse.json({ error: "Failed to load billing status." }, { status: 500 });
  }
}
