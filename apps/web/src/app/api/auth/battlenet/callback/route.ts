import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { RegionSchema } from "@hearth-and-trail/shared";
import { getDb, schema } from "@/db";
import {
  completeBattleNetSsoSignIn,
  createDrizzleBattleNetSsoStore,
  createSupabaseBattleNetSsoAdapters,
} from "@/lib/auth/battlenet-sso";
import {
  ensureProfileExists,
  requireSessionUser,
  UnauthorizedError,
} from "@/lib/auth/resolve-request-user";
import {
  discoverUserBattleNetCharacters,
  getSharedBattleNetClient,
} from "@/lib/battlenet/hydration";
import { encryptSecret } from "@/lib/crypto/token-cipher";
import { getBattleNetEnv, getTokenEncryptionKey } from "@/lib/env";

function clearBnetOAuthCookies(response: NextResponse) {
  response.cookies.delete("bnet_oauth_state");
  response.cookies.delete("bnet_oauth_region");
  response.cookies.delete("bnet_oauth_mode");
  response.cookies.delete("bnet_oauth_next");
}

function sanitizeNextPath(nextParam: string | undefined): string {
  if (!nextParam || !nextParam.startsWith("/") || nextParam.startsWith("//")) {
    return "/sync";
  }
  return nextParam;
}

function resolveOrigin(request: Request, fallbackOrigin: string): string {
  const forwardedHost = request.headers.get("x-forwarded-host")?.trim();
  if (forwardedHost && process.env.NODE_ENV !== "development") {
    return `https://${forwardedHost}`;
  }
  return fallbackOrigin;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const oauthError = url.searchParams.get("error");
  const origin = resolveOrigin(request, url.origin);

  const cookieStore = await cookies();
  const mode = cookieStore.get("bnet_oauth_mode")?.value === "login" ? "login" : "connect";
  const nextPath = sanitizeNextPath(cookieStore.get("bnet_oauth_next")?.value);
  const expectedState = cookieStore.get("bnet_oauth_state")?.value;
  const regionRaw = cookieStore.get("bnet_oauth_region")?.value ?? "us";
  const regionParsed = RegionSchema.safeParse(regionRaw);
  const region = regionParsed.success ? regionParsed.data : "us";

  if (mode === "login") {
    if (oauthError) {
      const codeParam = oauthError === "access_denied" ? "oauth_cancelled" : "bnet_oauth_failed";
      const errRedirect = NextResponse.redirect(
        new URL(`/login?error=${codeParam}&next=${encodeURIComponent(nextPath)}`, origin),
      );
      clearBnetOAuthCookies(errRedirect);
      return errRedirect;
    }

    if (!code || !state || !expectedState || state !== expectedState) {
      const failRedirect = NextResponse.redirect(
        new URL(`/login?error=bnet_invalid_state&next=${encodeURIComponent(nextPath)}`, origin),
      );
      clearBnetOAuthCookies(failRedirect);
      return failRedirect;
    }

    try {
      const env = getBattleNetEnv();
      const client = getSharedBattleNetClient();
      const tokenResult = await client.exchangeAuthorizationCode({
        code,
        redirectUri: env.redirectUri,
      });

      const userInfo = await client.getUserInfo(tokenResult.accessToken);
      const encryptedToken = encryptSecret(tokenResult.accessToken, getTokenEncryptionKey());
      const db = getDb();
      const store = createDrizzleBattleNetSsoStore(db);
      const { authAdmin, getSessionClient } = createSupabaseBattleNetSsoAdapters();
      const sessionClient = await getSessionClient();

      const ssoResult = await completeBattleNetSsoSignIn({
        store,
        authAdmin,
        sessionClient,
        userInfo,
        encryptedToken,
      });

      await discoverUserBattleNetCharacters(
        ssoResult.userId,
        region,
        tokenResult.accessToken,
        { client },
      ).catch(() => undefined);

      const response = NextResponse.redirect(new URL(nextPath, origin));
      clearBnetOAuthCookies(response);
      return response;
    } catch (err) {
      const reason =
        err instanceof Error && err.message === "bnet_missing_identity"
          ? "bnet_missing_identity"
          : "bnet_oauth_failed";
      const errRedirect = NextResponse.redirect(
        new URL(`/login?error=${reason}&next=${encodeURIComponent(nextPath)}`, origin),
      );
      clearBnetOAuthCookies(errRedirect);
      return errRedirect;
    }
  }

  try {
    const user = await requireSessionUser();

    if (!code || !state || !expectedState || state !== expectedState) {
      const failRedirect = NextResponse.redirect(
        new URL("/sync?bnet=error&reason=invalid_state", origin),
      );
      clearBnetOAuthCookies(failRedirect);
      return failRedirect;
    }

    const env = getBattleNetEnv();
    const client = getSharedBattleNetClient();
    const tokenResult = await client.exchangeAuthorizationCode({
      code,
      redirectUri: env.redirectUri,
    });

    const userInfo = await client.getUserInfo(tokenResult.accessToken).catch(() => ({
      battletag: undefined,
      sub: undefined,
      id: undefined,
    }));

    const encryptedToken = encryptSecret(tokenResult.accessToken, getTokenEncryptionKey());
    const db = getDb();
    await ensureProfileExists(db, user.userId, userInfo.battletag);

    const rawBnetId = userInfo.sub ?? userInfo.id;
    const normalizedBnetId =
      rawBnetId !== undefined && rawBnetId !== null && String(rawBnetId).trim().length > 0
        ? String(rawBnetId).trim()
        : undefined;

    await db
      .update(schema.profiles)
      .set({
        ...(normalizedBnetId ? { bnetAccountId: normalizedBnetId } : {}),
        ...(userInfo.battletag ? { bnetBattletag: userInfo.battletag } : {}),
        bnetTokenEncrypted: encryptedToken,
      })
      .where(eq(schema.profiles.id, user.userId));

    const discovery = await discoverUserBattleNetCharacters(
      user.userId,
      region,
      tokenResult.accessToken,
      { client },
    );

    const response = NextResponse.redirect(
      new URL(`/sync?bnet=connected&discovered=${discovery.discoveredCount}`, origin),
    );
    clearBnetOAuthCookies(response);
    return response;
  } catch (err) {
    if (err instanceof UnauthorizedError) {
      return NextResponse.redirect(new URL("/login?next=/sync", origin));
    }

    const errRedirect = NextResponse.redirect(
      new URL(
        `/sync?bnet=error&reason=${encodeURIComponent(err instanceof Error ? err.message : "oauth_failed")}`,
        origin,
      ),
    );
    clearBnetOAuthCookies(errRedirect);
    return errRedirect;
  }
}
