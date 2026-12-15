import { beforeEach, describe, expect, it, vi } from "vitest";

const { afterMock, requireSyncAuthMock, getDbMock, hydrateStaticItemsMock } = vi.hoisted(() => ({
  afterMock: vi.fn((fn: () => void) => fn()),
  requireSyncAuthMock: vi.fn(),
  getDbMock: vi.fn(() => ({})),
  hydrateStaticItemsMock: vi.fn(async () => undefined),
}));

vi.mock("next/server", async () => {
  const actual = await vi.importActual<typeof import("next/server")>("next/server");
  return {
    ...actual,
    after: afterMock,
  };
});

vi.mock("@/db", () => ({
  getDb: getDbMock,
}));

vi.mock("@/lib/auth/resolve-request-user", async () => {
  const actual = await vi.importActual<typeof import("@/lib/auth/resolve-request-user")>(
    "@/lib/auth/resolve-request-user",
  );
  return {
    ...actual,
    requireSyncAuth: requireSyncAuthMock,
  };
});

vi.mock("@/lib/battlenet/hydration", () => ({
  hydrateStaticItems: hydrateStaticItemsMock,
}));

vi.mock("@/lib/sync/ingest-service", async () => {
  const actual = await vi.importActual<typeof import("@/lib/sync/ingest-service")>(
    "@/lib/sync/ingest-service",
  );
  return {
    ...actual,
    createDrizzleSyncIngestStore: vi.fn(() => ({})),
    ingestSyncPayload: vi.fn(async ({ hydrateItems }) => {
      if (hydrateItems) {
        await hydrateItems("us", [12345]);
      }
      return {
        status: "success",
        preservedCloudData: false,
        syncRunId: "11111111-1111-4111-8111-111111111111",
        character: null,
        eventsInserted: 1,
        eventsSkipped: 0,
        snapshotsInserted: 0,
        snapshotsSkipped: 0,
        warnings: [],
        eventRefs: [],
        hcTransitionedToFallen: false,
      };
    }),
  };
});

import { UnauthorizedError } from "@/lib/auth/resolve-request-user";
import { POST } from "./route";

describe("POST /api/sync/events", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 401 when bearer sync auth or session fails", async () => {
    requireSyncAuthMock.mockRejectedValueOnce(new UnauthorizedError("Invalid or revoked Personal Sync Token."));

    const res = await POST(
      new Request("https://hearth-and-trail.vercel.app/api/sync/events", {
        method: "POST",
        body: JSON.stringify({}),
      }),
    );

    expect(res.status).toBe(401);
  });

  it("returns 400 on malformed sync payload", async () => {
    requireSyncAuthMock.mockResolvedValueOnce({
      userId: "user-1",
      authMethod: "sync_token",
    });

    const res = await POST(
      new Request("https://hearth-and-trail.vercel.app/api/sync/events", {
        method: "POST",
        body: JSON.stringify({ invalid: true }),
      }),
    );

    expect(res.status).toBe(400);
  });

  it("defers static item hydration via Next.js after() on valid sync", async () => {
    requireSyncAuthMock.mockResolvedValueOnce({
      userId: "user-1",
      authMethod: "sync_token",
    });

    const res = await POST(
      new Request("https://hearth-and-trail.vercel.app/api/sync/events", {
        method: "POST",
        body: JSON.stringify({
          source: "node_watcher",
          emptyFile: true,
        }),
      }),
    );

    expect(res.status).toBe(200);
    expect(afterMock).toHaveBeenCalledTimes(1);
    expect(hydrateStaticItemsMock).toHaveBeenCalledWith("us", [12345]);
  });
});
