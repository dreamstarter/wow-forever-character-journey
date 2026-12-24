import { beforeEach, describe, expect, it, vi } from "vitest";

const mockConstructEvent = vi.fn();
const mockSelectLimit = vi.fn();
const mockInsertValues = vi.fn();
const mockInsertReturning = vi.fn();
const mockUpdateSet = vi.fn();
const mockUpdateWhere = vi.fn();
const mockDeleteWhere = vi.fn();
const updatedTables: string[] = [];

vi.mock("@/lib/env", () => ({
  isStripeConfigured: () => true,
  getStripeEnv: () => ({
    secretKey: "sk_test_123",
    webhookSecret: "whsec_test_123",
    soloProPriceId: null,
    keepsakePosterPriceId: null,
    guildMuseumPriceId: null,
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
      values: (values: unknown) => {
        mockInsertValues(values);
        return {
          onConflictDoNothing: () => ({
            returning: mockInsertReturning,
          }),
        };
      },
    }),
    update: (table: { __tableName?: string }) => ({
      set: (values: unknown) => {
        updatedTables.push(table.__tableName ?? "unknown");
        mockUpdateSet(values);
        return {
          where: mockUpdateWhere,
        };
      },
    }),
    delete: () => ({
      where: mockDeleteWhere,
    }),
  }),
  schema: {
    stripeWebhookEvents: { eventId: "event_id", __tableName: "stripeWebhookEvents" },
    profiles: { id: "id", stripeCustomerId: "stripe_customer_id", __tableName: "profiles" },
    guildMuseums: {
      id: "id",
      stripeSubscriptionId: "stripe_subscription_id",
      __tableName: "guildMuseums",
    },
    keepsakeOrders: {
      stripeCheckoutSessionId: "stripe_checkout_session_id",
      __tableName: "keepsakeOrders",
    },
  },
}));

import { POST } from "./route";

describe("POST /api/billing/webhook", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    updatedTables.length = 0;
    mockSelectLimit.mockResolvedValue([]);
    mockInsertReturning.mockResolvedValue([{ eventId: "evt_new" }]);
    mockUpdateWhere.mockResolvedValue(undefined);
    mockDeleteWhere.mockResolvedValue(undefined);
  });

  it("rejects missing signature header with 400", async () => {
    const req = new Request("http://localhost:3000/api/billing/webhook", {
      method: "POST",
      body: "{}",
    });
    const res = await POST(req);
    expect(res.status).toBe(400);
  });

  it("rejects invalid webhook signature with 400", async () => {
    mockConstructEvent.mockImplementationOnce(() => {
      throw new Error("No signatures found matching the expected signature for payload");
    });

    const req = new Request("http://localhost:3000/api/billing/webhook", {
      method: "POST",
      headers: { "stripe-signature": "sig_bad" },
      body: "{}",
    });
    const res = await POST(req);
    expect(res.status).toBe(400);
    expect(mockInsertValues).not.toHaveBeenCalled();
  });

  it("skips duplicate webhook deliveries atomically via onConflictDoNothing", async () => {
    mockConstructEvent.mockReturnValueOnce({
      id: "evt_dup",
      type: "checkout.session.completed",
      data: { object: {} },
    });
    mockInsertReturning.mockResolvedValueOnce([]);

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

  it("defers unpaid checkout.session.completed without granting entitlements", async () => {
    mockConstructEvent.mockReturnValueOnce({
      id: "evt_unpaid",
      type: "checkout.session.completed",
      data: {
        object: {
          id: "cs_unpaid",
          payment_status: "unpaid",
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
    const json = (await res.json()) as { deferred?: boolean };
    expect(json.deferred).toBe(true);
    expect(mockUpdateWhere).not.toHaveBeenCalled();
  });

  it("activates Solo Pro on paid checkout.session.completed", async () => {
    mockConstructEvent.mockReturnValueOnce({
      id: "evt_pro",
      type: "checkout.session.completed",
      data: {
        object: {
          id: "cs_1",
          payment_status: "paid",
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
    expect(updatedTables).toEqual(["profiles"]);
    expect(mockUpdateWhere).toHaveBeenCalledTimes(1);
  });

  it("routes guild_museum cancellation to guildMuseums without downgrading profiles", async () => {
    mockConstructEvent.mockReturnValueOnce({
      id: "evt_guild_cancel",
      type: "customer.subscription.deleted",
      data: {
        object: {
          id: "sub_guild_1",
          customer: "cus_1",
          status: "canceled",
          metadata: {},
          items: { data: [] },
        },
      },
    });
    mockSelectLimit.mockResolvedValueOnce([{ id: "guild-museum-1" }]);

    const req = new Request("http://localhost:3000/api/billing/webhook", {
      method: "POST",
      headers: { "stripe-signature": "sig_ok" },
      body: "{}",
    });
    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(updatedTables).toEqual(["guildMuseums"]);
    expect(mockUpdateWhere).toHaveBeenCalledTimes(1);
  });

  it("downgrades profile to free on solo_pro customer.subscription.deleted", async () => {
    mockConstructEvent.mockReturnValueOnce({
      id: "evt_del",
      type: "customer.subscription.deleted",
      data: {
        object: {
          id: "sub_1",
          customer: "cus_1",
          status: "canceled",
          metadata: { product: "solo_pro", userId: "user-1" },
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
    expect(updatedTables).toEqual(["profiles"]);
    expect(mockUpdateWhere).toHaveBeenCalledTimes(1);
  });

  it("deletes claimed webhook event row if fulfillment throws so Stripe can retry", async () => {
    mockConstructEvent.mockReturnValueOnce({
      id: "evt_retry",
      type: "checkout.session.completed",
      data: {
        object: {
          id: "cs_retry",
          payment_status: "paid",
          customer: "cus_1",
          subscription: "sub_1",
          metadata: { product: "solo_pro", userId: "user-1" },
        },
      },
    });
    mockUpdateWhere.mockRejectedValueOnce(new Error("transient DB error"));

    const req = new Request("http://localhost:3000/api/billing/webhook", {
      method: "POST",
      headers: { "stripe-signature": "sig_ok" },
      body: "{}",
    });
    await expect(POST(req)).rejects.toThrow("transient DB error");
    expect(mockDeleteWhere).toHaveBeenCalledTimes(1);
  });
});
