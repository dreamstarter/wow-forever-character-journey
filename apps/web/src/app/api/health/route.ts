import { PLATFORM_COMPAT } from "@hearth-and-trail/shared/compat";
import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({
    status: "ok",
    app: PLATFORM_COMPAT.app,
    version: PLATFORM_COMPAT.webVersion,
    compat: {
      wowForeverBuild: PLATFORM_COMPAT.wowForeverBuild,
      wowInterface: PLATFORM_COMPAT.wowInterface,
      addonVersion: PLATFORM_COMPAT.addonVersion,
      minAddonVersion: PLATFORM_COMPAT.minAddonVersion,
      watcherVersion: PLATFORM_COMPAT.watcherVersion,
      minWatcherVersion: PLATFORM_COMPAT.minWatcherVersion,
      savedVariablesSchemaVersion: PLATFORM_COMPAT.savedVariablesSchemaVersion,
      dbSchemaRevision: PLATFORM_COMPAT.dbSchemaRevision,
    },
    timestamp: new Date().toISOString(),
  });
}
