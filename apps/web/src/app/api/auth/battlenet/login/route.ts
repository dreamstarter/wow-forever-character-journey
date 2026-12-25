import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { RegionSchema } from "@hearth-and-trail/shared";
import { setBnetOAuthCookies } from "@/lib/auth/bnet-oauth-cookies";
import { buildBattleNetAuthorizeUrl } from "@/lib/battlenet/client";
import { getBattleNetEnv } from "@/lib/env";
import { sanitizeNextPath } from "@/lib/http/origin";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const nextPath = sanitizeNextPath(url.searchParams.get("next"));
  const regionParsed = RegionSchema.safeParse(
    (url.searchParams.get("region") ?? "us").toLowerCase(),
  );
  const region = regionParsed.success ? regionParsed.data : "us";

  try {
    const env = getBattleNetEnv();
    const state = randomBytes(24).toString("hex");

    const authorizeUrl = buildBattleNetAuthorizeUrl({
      clientId: env.clientId,
      redirectUri: env.redirectUri,
      state,
    });

    const response = NextResponse.redirect(authorizeUrl);
    setBnetOAuthCookies(response, { state, region, mode: "login", nextPath });

    return response;
  } catch {
    return NextResponse.redirect(
      new URL(
        `/login?error=bnet_not_configured&next=${encodeURIComponent(nextPath)}`,
        url.origin,
      ),
    );
  }
}
