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
  const originHeader = request.headers.get("origin");
  if (originHeader && /^https?:\/\//i.test(originHeader)) {
    return originHeader.replace(/\/+$/, "");
  }
  return getStripeEnv().appUrl;
}
