import { NextResponse } from "next/server";
import { resolveForwardedOrigin, sanitizeNextPath } from "@/lib/http/origin";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const oauthError = url.searchParams.get("error");
  const nextPath = sanitizeNextPath(url.searchParams.get("next"));
  const origin = resolveForwardedOrigin(request, url.origin);

  if (oauthError) {
    const mappedError =
      oauthError === "access_denied" ? "oauth_cancelled" : "auth_callback_failed";
    return NextResponse.redirect(
      new URL(`/login?error=${mappedError}&next=${encodeURIComponent(nextPath)}`, origin),
    );
  }

  if (code) {
    const supabase = await createServerSupabaseClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return NextResponse.redirect(new URL(nextPath, origin));
    }
  }

  return NextResponse.redirect(
    new URL(`/login?error=auth_callback_failed&next=${encodeURIComponent(nextPath)}`, origin),
  );
}
