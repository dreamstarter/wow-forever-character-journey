/**
 * Single-source compatibility manifest shared across `@hearth-and-trail/web`,
 * `@hearth-and-trail/sync-watcher`, and browser sync tooling.
 * Browser-safe: contains zero Node built-ins.
 */
export const PLATFORM_COMPAT = {
  app: "hearth-and-trail",
  webVersion: "0.9.0",
  addonVersion: "0.4.1",
  minAddonVersion: "0.2.0",
  watcherVersion: "0.4.0",
  minWatcherVersion: "0.1.0",
  wowForeverBuild: "1.60.1",
  wowInterface: 16001,
  savedVariablesSchemaVersion: 1,
  dbSchemaRevision: "0008_guild_and_community_privacy",
  defaultStaticNamespaces: {
    us: "static-1.60.1_70399-forever-us",
    eu: "static-1.60.1_70399-forever-eu",
    kr: "static-1.60.1_70399-forever-kr",
    tw: "static-1.60.1_70399-forever-tw",
  },
} as const;

export type PlatformCompat = typeof PLATFORM_COMPAT;
