import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isConfiguredValue } from "@/lib/env";

/**
 * Returns true when an incoming request does not carry or require Supabase session
 * cookie refresh (health probes, static downloads, `Bearer hat_sync_...` sync calls,
 * or stateless API requests without `sb-*` cookies).
 */
export function shouldSkipSessionRefresh(
  pathname: string,
  authorizationHeader: string | null,
  cookieNames: string[],
): boolean {
  if (pathname === "/api/health" || pathname.startsWith("/downloads/")) {
    return true;
  }

  if (authorizationHeader?.trim().toLowerCase().startsWith("bearer hat_sync_")) {
    return true;
  }

  if (pathname.startsWith("/api/") && !cookieNames.some((name) => name.startsWith("sb-"))) {
    return true;
  }

  return false;
}

/**
 * Refreshes expired Supabase Auth cookies on incoming requests without blocking
 * public Chronicle routes (`/`, `/c/*`, `/hall-of-the-fallen`, `/api/health`, `/api/sync/*`).
 */
export async function updateSession(request: NextRequest): Promise<NextResponse> {
  if (
    shouldSkipSessionRefresh(
      request.nextUrl.pathname,
      request.headers.get("authorization"),
      request.cookies.getAll().map((c) => c.name),
    )
  ) {
    return NextResponse.next({ request });
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!isConfiguredValue(url) || !isConfiguredValue(publishableKey)) {
    return NextResponse.next({ request });
  }

  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(url.trim(), publishableKey.trim(), {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet: Array<{ name: string; value: string; options: CookieOptions }>) {
        cookiesToSet.forEach(({ name, value }) => {
          request.cookies.set(name, value);
        });
        supabaseResponse = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => {
          supabaseResponse.cookies.set(name, value, options);
        });
      },
    },
  });

  // Validates JWT signature against project public keys and refreshes cookies when needed.
  await supabase.auth.getClaims();

  return supabaseResponse;
}
