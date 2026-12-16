import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { RegionSchema } from "@hearth-and-trail/shared";
import { buildBattleNetAuthorizeUrl } from "@/lib/battlenet/client";
import { getBattleNetEnv } from "@/lib/env";

function sanitizeNextPath(nextParam: string | null): string {
  if (!nextParam || !nextParam.startsWith("/") || nextParam.startsWith("//")) {
    return "/sync";
  }
  return nextParam;
}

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
    const secure = process.env.NODE_ENV === "production";

    response.cookies.set("bnet_oauth_state", state, {
      httpOnly: true,
      sameSite: "lax",
      secure,
      path: "/",
      maxAge: 600,
    });
    response.cookies.set("bnet_oauth_region", region, {
      httpOnly: true,
      sameSite: "lax",
      secure,
      path: "/",
      maxAge: 600,
    });
    response.cookies.set("bnet_oauth_mode", "login", {
      httpOnly: true,
      sameSite: "lax",
      secure,
      path: "/",
      maxAge: 600,
    });
    response.cookies.set("bnet_oauth_next", nextPath, {
      httpOnly: true,
      sameSite: "lax",
      secure,
      path: "/",
      maxAge: 600,
    });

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
