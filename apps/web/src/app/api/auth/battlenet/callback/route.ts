import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { RegionSchema } from "@hearth-and-trail/shared";
import { getDb, schema } from "@/db";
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

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");

  try {
    const user = await requireSessionUser();
    const cookieStore = await cookies();
    const expectedState = cookieStore.get("bnet_oauth_state")?.value;
    const regionRaw = cookieStore.get("bnet_oauth_region")?.value ?? "us";
    const regionParsed = RegionSchema.safeParse(regionRaw);
    const region = regionParsed.success ? regionParsed.data : "us";

    if (!code || !state || !expectedState || state !== expectedState) {
      const failRedirect = NextResponse.redirect(
        new URL("/sync?bnet=error&reason=invalid_state", url.origin),
      );
      failRedirect.cookies.delete("bnet_oauth_state");
      failRedirect.cookies.delete("bnet_oauth_region");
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
    }));

    const encryptedToken = encryptSecret(tokenResult.accessToken, getTokenEncryptionKey());
    const db = getDb();
    await ensureProfileExists(db, user.userId, userInfo.battletag);

    await db
      .update(schema.profiles)
      .set({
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
      new URL(`/sync?bnet=connected&discovered=${discovery.discoveredCount}`, url.origin),
    );
    response.cookies.delete("bnet_oauth_state");
    response.cookies.delete("bnet_oauth_region");
    return response;
  } catch (err) {
    if (err instanceof UnauthorizedError) {
      return NextResponse.redirect(new URL("/login?next=/sync", url.origin));
    }

    const errRedirect = NextResponse.redirect(
      new URL(
        `/sync?bnet=error&reason=${encodeURIComponent(err instanceof Error ? err.message : "oauth_failed")}`,
        url.origin,
      ),
    );
    errRedirect.cookies.delete("bnet_oauth_state");
    errRedirect.cookies.delete("bnet_oauth_region");
    return errRedirect;
  }
}
