import { getCliHelpText, loadWatcherConfig } from "./config";
import { runOnce, startContinuousWatcher } from "./watcher";

async function main(): Promise<void> {
  const config = loadWatcherConfig(process.argv.slice(2), process.env);

  if (config.help) {
    console.log(getCliHelpText());
    return;
  }

  if (config.once) {
    await runOnce(config);
    return;
  }

  const shutdown = await startContinuousWatcher(config);

  const handleSignal = (signal: string) => {
    console.log(`\n[sync-watcher] Received ${signal}; shutting down cleanly...`);
    void shutdown().finally(() => {
      process.exit(0);
    });
  };

  process.on("SIGINT", () => handleSignal("SIGINT"));
  process.on("SIGTERM", () => handleSignal("SIGTERM"));
}

main().catch((err) => {
  console.error(
    `[sync-watcher] Fatal error: ${err instanceof Error ? err.message : String(err)}`,
  );
  process.exit(1);
});
