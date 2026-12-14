import { SyncBatchSchema, computeEventHash } from "@hearth-and-trail/shared";

export { SyncBatchSchema, computeEventHash };

function main(): void {
  const schemaReady = typeof SyncBatchSchema.safeParse === "function";
  const hashReady = typeof computeEventHash === "function";

  console.log(
    `[hearth-and-trail/sync-watcher] Phase 4 watcher scaffold ready (schema=${schemaReady}, hash=${hashReady}).`,
  );
}

main();
