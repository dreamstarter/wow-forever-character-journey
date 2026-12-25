import { afterEach, describe, expect, it } from "vitest";
import { resolveAppOrigin, sanitizeNextPath } from "./origin";

const ORIGINAL_APP_URL = process.env.NEXT_PUBLIC_APP_URL;
const ORIGINAL_STRIPE_KEY = process.env.STRIPE_SECRET_KEY;

afterEach(() => {
  if (ORIGINAL_APP_URL === undefined) {
    delete process.env.NEXT_PUBLIC_APP_URL;
  } else {
    process.env.NEXT_PUBLIC_APP_URL = ORIGINAL_APP_URL;
  }
  if (ORIGINAL_STRIPE_KEY === undefined) {
    delete process.env.STRIPE_SECRET_KEY;
  } else {
    process.env.STRIPE_SECRET_KEY = ORIGINAL_STRIPE_KEY;
  }
});

describe("http origin helpers", () => {
  it("resolves NEXT_PUBLIC_APP_URL even when STRIPE_SECRET_KEY is unset", () => {
    delete process.env.STRIPE_SECRET_KEY;
    process.env.NEXT_PUBLIC_APP_URL = "https://hearth-and-trail.vercel.app/";

    const req = new Request("https://hearth-and-trail.vercel.app/api/guilds/1/recap", {
      method: "POST",
    });

    expect(resolveAppOrigin(req)).toBe("https://hearth-and-trail.vercel.app");
  });

  it("rejects spoofed Origin headers and falls back to configured app URL", () => {
    process.env.NEXT_PUBLIC_APP_URL = "https://hearth-and-trail.vercel.app";

    const spoofed = new Request("https://hearth-and-trail.vercel.app/api/billing/checkout", {
      method: "POST",
      headers: { origin: "https://evil.example.com" },
    });

    expect(resolveAppOrigin(spoofed)).toBe("https://hearth-and-trail.vercel.app");
  });

  it("sanitizes OAuth next paths against open redirects", () => {
    expect(sanitizeNextPath("/settings")).toBe("/settings");
    expect(sanitizeNextPath("//evil.com/phish")).toBe("/sync");
    expect(sanitizeNextPath("https://evil.com")).toBe("/sync");
    expect(sanitizeNextPath(null, "/")).toBe("/");
  });
});
