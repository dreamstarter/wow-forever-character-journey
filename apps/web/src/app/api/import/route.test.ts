import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getMockLevel60ExportString } from "@hearth-and-trail/shared/export-codec";

const mockSelectLimit = vi.fn();
const mockInsertValues = vi.fn();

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
  }),
  schema: {
    importedChronicles: {
      shortId: "short_id",
      realmSlug: "realm_slug",
      characterSlug: "character_slug",
      payloadHash: "payload_hash",
    },
  },
}));

import { POST } from "./route";

describe("POST /api/import", () => {
  beforeEach(() => {
    mockSelectLimit.mockReset();
    mockInsertValues.mockReset();
  });

  it("rejects malformed export strings with HTTP 400", async () => {
    const req = new NextRequest("http://localhost:3000/api/import", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-forwarded-for": "10.0.0.1" },
      body: JSON.stringify({ exportString: "NOT_VALID" }),
    });

    const res = await POST(req);
    expect(res.status).toBe(400);
    const json = (await res.json()) as { error?: string };
    expect(json.error).toMatch(/HT1:/);
  });

  it("persists a valid HT1: Chronicle export and returns shareable URLs", async () => {
    mockSelectLimit.mockResolvedValueOnce([]);
    mockInsertValues.mockResolvedValueOnce(undefined);

    const req = new NextRequest("http://localhost:3000/api/import", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-forwarded-for": "10.0.0.2" },
      body: JSON.stringify({ exportString: getMockLevel60ExportString() }),
    });

    const res = await POST(req);
    expect(res.status).toBe(201);
    const json = (await res.json()) as {
      shortId: string;
      sharePath: string;
      realmPath: string;
      deduplicated: boolean;
    };
    expect(json.deduplicated).toBe(false);
    expect(json.sharePath).toBe(`/c/i/${json.shortId}`);
    expect(json.realmPath).toBe("/c/us-normal/aldric-stormwind");
    expect(mockInsertValues).toHaveBeenCalledTimes(1);
  });

  it("deduplicates identical re-imports cleanly", async () => {
    mockSelectLimit.mockResolvedValueOnce([
      { shortId: "abc1234567", realmSlug: "us-normal", characterSlug: "aldric-stormwind" },
    ]);

    const req = new NextRequest("http://localhost:3000/api/import", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-forwarded-for": "10.0.0.3" },
      body: JSON.stringify({ exportString: getMockLevel60ExportString() }),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    const json = (await res.json()) as { shortId: string; deduplicated: boolean };
    expect(json.deduplicated).toBe(true);
    expect(json.shortId).toBe("abc1234567");
    expect(mockInsertValues).not.toHaveBeenCalled();
  });
});
