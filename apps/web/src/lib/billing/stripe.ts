import Stripe from "stripe";
import { getStripeEnv } from "@/lib/env";

export { resolveAppOrigin } from "@/lib/http/origin";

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
