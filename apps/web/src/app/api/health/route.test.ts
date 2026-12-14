import { describe, expect, it } from "vitest";
import { GET } from "./route";

describe("GET /api/health", () => {
  it("returns ok status for Hearth and Trail Phase 0", async () => {
    const response = await GET();
    expect(response.status).toBe(200);

    const body = (await response.json()) as {
      status: string;
      app: string;
      phase: number;
      timestamp: string;
    };

    expect(body.status).toBe("ok");
    expect(body.app).toBe("hearth-and-trail");
    expect(body.phase).toBe(0);
    expect(typeof body.timestamp).toBe("string");
  });
});
