import { getAppUrl } from "@/lib/env";

/**
 * Resolves the canonical application origin for callbacks, checkout URLs, and webhook embeds.
 * Validates the incoming `Origin` header strictly against `NEXT_PUBLIC_APP_URL`
 * (allowing localhost/127.0.0.1 in non-production) to prevent Origin spoofing.
 */
export function resolveAppOrigin(request: Request): string {
  const configured = getAppUrl();
  const originHeader = request.headers.get("origin");
  if (!originHeader) {
    return configured;
  }

  try {
    const parsed = new URL(originHeader);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return configured;
    }
    const configuredUrl = new URL(configured);
    if (parsed.protocol === configuredUrl.protocol && parsed.host === configuredUrl.host) {
      return parsed.origin;
    }
    if (
      process.env.NODE_ENV !== "production" &&
      (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1")
    ) {
      return parsed.origin;
    }
  } catch {
    // Fall back to configured appUrl on malformed Origin header
  }

  return configured;
}

/**
 * Resolves the request origin for OAuth redirects behind Vercel/reverse proxies.
 */
export function resolveForwardedOrigin(request: Request, fallbackOrigin: string): string {
  const forwardedHost = request.headers.get("x-forwarded-host")?.trim();
  if (forwardedHost && process.env.NODE_ENV !== "development") {
    return `https://${forwardedHost}`;
  }
  return fallbackOrigin;
}

/**
 * Prevents open redirects by allowing only relative single-slash internal paths.
 */
export function sanitizeNextPath(nextParam: string | null | undefined, fallback = "/sync"): string {
  if (!nextParam || !nextParam.startsWith("/") || nextParam.startsWith("//")) {
    return fallback;
  }
  return nextParam;
}
