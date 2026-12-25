import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { RegionSchema } from "@hearth-and-trail/shared";
import { requireSessionUser, UnauthorizedError } from "@/lib/auth/resolve-request-user";
import { setBnetOAuthCookies } from "@/lib/auth/bnet-oauth-cookies";
import { buildBattleNetAuthorizeUrl } from "@/lib/battlenet/client";
import { getBattleNetEnv } from "@/lib/env";

export async function GET(request: Request) {
  try {
    await requireSessionUser();
    const url = new URL(request.url);
    const regionParsed = RegionSchema.safeParse(
      (url.searchParams.get("region") ?? "us").toLowerCase(),
    );
    const region = regionParsed.success ? regionParsed.data : "us";

    const env = getBattleNetEnv();
    const state = randomBytes(24).toString("hex");

    const authorizeUrl = buildBattleNetAuthorizeUrl({
      clientId: env.clientId,
      redirectUri: env.redirectUri,
      state,
    });

    const response = NextResponse.redirect(authorizeUrl);
    setBnetOAuthCookies(response, { state, region, mode: "connect" });

    return response;
  } catch (err) {
    if (err instanceof UnauthorizedError) {
      return NextResponse.redirect(new URL("/login?next=/sync", request.url));
    }
    return NextResponse.json({ error: "Failed to initiate Battle.net OAuth." }, { status: 500 });
  }
}
