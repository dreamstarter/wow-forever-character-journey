import { beforeEach, describe, expect, it, vi } from "vitest";

const mockRequireSessionUser = vi.fn();
const mockIsStripeConfigured = vi.fn();
const mockGetStripeEnv = vi.fn();
const mockCreateCustomer = vi.fn();
const mockCreateSession = vi.fn();
const mockSelectLimit = vi.fn();
const mockInsertValues = vi.fn();

vi.mock("@/lib/auth/resolve-request-user", () => ({
  UnauthorizedError: class UnauthorizedError extends Error {},
  requireSessionUser: () => mockRequireSessionUser(),
}));

vi.mock("@/lib/env", () => ({
  isStripeConfigured: () => mockIsStripeConfigured(),
  getStripeEnv: () => mockGetStripeEnv(),
}));

vi.mock("@/lib/billing/stripe", () => ({
  getStripeClient: () => ({
    customers: { create: mockCreateCustomer },
    checkout: { sessions: { create: mockCreateSession } },
  }),
  resolveAppOrigin: () => "http://localhost:3000",
}));

vi.mock("@/db", () => ({
  getDb: () => ({
    select: () => ({
      from: () => ({
        where: () => ({
          limit: mockSelectLimit,
        }),
      }),
    }),
    update: () => ({
      set: () => ({
        where: vi.fn().mockResolvedValue(undefined),
      }),
    }),
    insert: () => ({
      values: mockInsertValues,
    }),
  }),
  schema: {
    profiles: { id: "id", stripeCustomerId: "stripe_customer_id" },
    characters: {
      id: "id",
      userId: "user_id",
      region: "region",
      slug: "slug",
      firstName: "first_name",
      surname: "surname",
      currentLevel: "current_level",
    },
    keepsakeOrders: {},
  },
}));

import { POST } from "./route";

describe("POST /api/billing/checkout", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireSessionUser.mockResolvedValue({ userId: "user-1", email: "test@example.com" });
    mockGetStripeEnv.mockReturnValue({
      secretKey: "sk_test_123",
      webhookSecret: "whsec_123",
      soloProPriceId: null,
      keepsakePosterPriceId: null,
      appUrl: "http://localhost:3000",
    });
  });

  it("returns 503 cleanly when Stripe is not configured", async () => {
    mockIsStripeConfigured.mockReturnValue(false);
    const req = new Request("http://localhost:3000/api/billing/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ product: "solo_pro" }),
    });
    const res = await POST(req);
    expect(res.status).toBe(503);
    const json = (await res.json()) as { code?: string };
    expect(json.code).toBe("stripe_not_configured");
  });

  it("creates a Solo Pro subscription checkout session", async () => {
    mockIsStripeConfigured.mockReturnValue(true);
    mockSelectLimit.mockResolvedValueOnce([{ id: "user-1", stripeCustomerId: "cus_123" }]);
    mockCreateSession.mockResolvedValueOnce({
      id: "cs_sub_1",
      url: "https://checkout.stripe.com/pay/cs_sub_1",
    });

    const req = new Request("http://localhost:3000/api/billing/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ product: "solo_pro" }),
    });
    const res = await POST(req);
    expect(res.status).toBe(200);
    const json = (await res.json()) as { url: string; sessionId: string };
    expect(json.sessionId).toBe("cs_sub_1");
    expect(mockCreateSession).toHaveBeenCalledWith(
      expect.objectContaining({ mode: "subscription", customer: "cus_123" }),
    );
  });

  it("creates a one-time keepsake poster checkout session and logs pending order", async () => {
    mockIsStripeConfigured.mockReturnValue(true);
    mockSelectLimit
      .mockResolvedValueOnce([{ id: "user-1", stripeCustomerId: "cus_123" }])
      .mockResolvedValueOnce([
        {
          id: "11111111-1111-4111-8111-111111111111",
          region: "us",
          slug: "aldric-stormwind",
          firstName: "Aldric",
          surname: "Stormwind",
          currentLevel: 60,
        },
      ]);
    mockCreateSession.mockResolvedValueOnce({
      id: "cs_pay_1",
      url: "https://checkout.stripe.com/pay/cs_pay_1",
    });
    mockInsertValues.mockResolvedValueOnce(undefined);

    const req = new Request("http://localhost:3000/api/billing/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        product: "keepsake_poster",
        characterId: "11111111-1111-4111-8111-111111111111",
        posterTheme: "parchment",
      }),
    });
    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(mockInsertValues).toHaveBeenCalledTimes(1);
    expect(mockCreateSession).toHaveBeenCalledWith(
      expect.objectContaining({ mode: "payment", customer: "cus_123" }),
    );
  });
});
