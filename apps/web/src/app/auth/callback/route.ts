import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";

function sanitizeRedirectPath(nextParam: string | null): string {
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
  const oauthError = url.searchParams.get("error");
  const nextPath = sanitizeRedirectPath(url.searchParams.get("next"));
  const origin = resolveOrigin(request, url.origin);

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
