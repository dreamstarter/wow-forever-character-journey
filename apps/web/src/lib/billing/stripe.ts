import Stripe from "stripe";
import { getStripeEnv } from "@/lib/env";

let cachedClient: Stripe | null = null;
let cachedKey: string | null = null;

export function getStripeClient(): Stripe {
  const { secretKey } = getStripeEnv();
  if (!cachedClient || cachedKey !== secretKey) {
    cachedClient = new Stripe(secretKey);
    cachedKey = secretKey;
  }
  return cachedClient;
}

export function resolveAppOrigin(request: Request): string {
  const configured = getStripeEnv().appUrl;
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
