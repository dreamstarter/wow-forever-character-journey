import { PLATFORM_COMPAT } from "@hearth-and-trail/shared/compat";
import { describe, expect, it } from "vitest";
import { GET } from "./route";

describe("GET /api/health", () => {
  it("returns ok status and compatibility metadata for Hearth and Trail", async () => {
    const response = await GET();
    expect(response.status).toBe(200);

    const body = (await response.json()) as {
      status: string;
      app: string;
      version: string;
      compat: {
        wowForeverBuild: string;
        wowInterface: number;
        addonVersion: string;
        minAddonVersion: string;
        watcherVersion: string;
        minWatcherVersion: string;
        savedVariablesSchemaVersion: number;
        dbSchemaRevision: string;
      };
      timestamp: string;
    };

    expect(body.status).toBe("ok");
    expect(body.app).toBe("hearth-and-trail");
    expect(body.version).toBe(PLATFORM_COMPAT.webVersion);
    expect(body.compat).toEqual({
      wowForeverBuild: PLATFORM_COMPAT.wowForeverBuild,
      wowInterface: 16001,
      addonVersion: PLATFORM_COMPAT.addonVersion,
      minAddonVersion: PLATFORM_COMPAT.minAddonVersion,
      watcherVersion: PLATFORM_COMPAT.watcherVersion,
      minWatcherVersion: PLATFORM_COMPAT.minWatcherVersion,
      savedVariablesSchemaVersion: PLATFORM_COMPAT.savedVariablesSchemaVersion,
      dbSchemaRevision: PLATFORM_COMPAT.dbSchemaRevision,
    });
    expect(typeof body.timestamp).toBe("string");
  });
});
