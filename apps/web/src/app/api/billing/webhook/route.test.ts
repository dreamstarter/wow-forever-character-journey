import { beforeEach, describe, expect, it, vi } from "vitest";

const mockConstructEvent = vi.fn();
const mockSelectLimit = vi.fn();
const mockInsertValues = vi.fn();
const mockUpdateWhere = vi.fn();

vi.mock("@/lib/env", () => ({
  isStripeConfigured: () => true,
  getStripeEnv: () => ({
    secretKey: "sk_test_123",
    webhookSecret: "whsec_test_123",
    soloProPriceId: null,
    keepsakePosterPriceId: null,
    appUrl: "http://localhost:3000",
  }),
}));

vi.mock("@/lib/billing/stripe", () => ({
  getStripeClient: () => ({
    webhooks: { constructEvent: mockConstructEvent },
  }),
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
    insert: () => ({
      values: mockInsertValues,
    }),
    update: () => ({
      set: () => ({
        where: mockUpdateWhere,
      }),
    }),
  }),
  schema: {
    stripeWebhookEvents: { eventId: "event_id" },
    profiles: { id: "id", stripeCustomerId: "stripe_customer_id" },
    keepsakeOrders: { stripeCheckoutSessionId: "stripe_checkout_session_id" },
  },
}));

import { POST } from "./route";

describe("POST /api/billing/webhook", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSelectLimit.mockResolvedValue([]);
    mockInsertValues.mockResolvedValue(undefined);
    mockUpdateWhere.mockResolvedValue(undefined);
  });

  it("rejects missing signature header with 400", async () => {
    const req = new Request("http://localhost:3000/api/billing/webhook", {
      method: "POST",
      body: "{}",
    });
    const res = await POST(req);
    expect(res.status).toBe(400);
  });

  it("skips already-processed webhook deliveries idempotently", async () => {
    mockConstructEvent.mockReturnValueOnce({
      id: "evt_dup",
      type: "checkout.session.completed",
      data: { object: {} },
    });
    mockSelectLimit.mockResolvedValueOnce([{ eventId: "evt_dup" }]);

    const req = new Request("http://localhost:3000/api/billing/webhook", {
      method: "POST",
      headers: { "stripe-signature": "sig_ok" },
      body: "{}",
    });
    const res = await POST(req);
    expect(res.status).toBe(200);
    const json = (await res.json()) as { duplicate?: boolean };
    expect(json.duplicate).toBe(true);
    expect(mockUpdateWhere).not.toHaveBeenCalled();
  });

  it("activates Solo Pro on checkout.session.completed", async () => {
    mockConstructEvent.mockReturnValueOnce({
      id: "evt_pro",
      type: "checkout.session.completed",
      data: {
        object: {
          id: "cs_1",
          customer: "cus_1",
          subscription: "sub_1",
          metadata: { product: "solo_pro", userId: "user-1" },
        },
      },
    });

    const req = new Request("http://localhost:3000/api/billing/webhook", {
      method: "POST",
      headers: { "stripe-signature": "sig_ok" },
      body: "{}",
    });
    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(mockInsertValues).toHaveBeenCalledWith({
      eventId: "evt_pro",
      eventType: "checkout.session.completed",
    });
    expect(mockUpdateWhere).toHaveBeenCalledTimes(1);
  });

  it("downgrades profile to free on customer.subscription.deleted", async () => {
    mockConstructEvent.mockReturnValueOnce({
      id: "evt_del",
      type: "customer.subscription.deleted",
      data: {
        object: {
          id: "sub_1",
          customer: "cus_1",
          status: "canceled",
          items: { data: [] },
        },
      },
    });

    const req = new Request("http://localhost:3000/api/billing/webhook", {
      method: "POST",
      headers: { "stripe-signature": "sig_ok" },
      body: "{}",
    });
    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(mockUpdateWhere).toHaveBeenCalledTimes(1);
  });
});
