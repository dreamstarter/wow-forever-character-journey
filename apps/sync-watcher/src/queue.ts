import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import type { AccountVaultBatch, HashedSyncBatch } from "@hearth-and-trail/shared";

export interface EmptyFileNoticePayload {
  accountName: string;
  warnings: string[];
}

export interface QueuedSyncItem {
  id: string;
  kind?: "batch" | "empty_file" | "vault";
  batch?: HashedSyncBatch;
  vaultBatch?: AccountVaultBatch;
  emptyFileNotice?: EmptyFileNoticePayload;
  attempts: number;
  nextAttemptAt: number;
  lastError?: string;
  queuedAt: number;
}

const BACKOFF_SECONDS = [5, 15, 45, 120, 300] as const;

export function computeBackoffMs(attempts: number): number {
  const idx = Math.min(Math.max(0, attempts - 1), BACKOFF_SECONDS.length - 1);
  return BACKOFF_SECONDS[idx]! * 1000;
}

async function atomicWriteJson(filePath: string, data: unknown): Promise<void> {
  await mkdir(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  await writeFile(tmpPath, JSON.stringify(data, null, 2), "utf8");
  await rename(tmpPath, filePath);
}

/**
 * Persistent JSON queue storing failed sync batches across watcher restarts
 * with exponential backoff retry scheduling.
 */
export class OfflineSyncQueue {
  private readonly filePath: string;
  private items: QueuedSyncItem[] = [];
  private loaded = false;

  constructor(backupRootDir: string) {
    this.filePath = path.join(backupRootDir, "pending-queue.json");
  }

  async load(): Promise<QueuedSyncItem[]> {
    if (this.loaded) return this.items;
    try {
      const raw = await readFile(this.filePath, "utf8");
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) {
        this.items = parsed.filter((entry): entry is QueuedSyncItem => {
          if (!entry || typeof entry !== "object") return false;
          const candidate = entry as QueuedSyncItem;
          if (typeof candidate.id !== "string") return false;
          if (candidate.kind === "empty_file") {
            return Boolean(
              candidate.emptyFileNotice &&
                typeof candidate.emptyFileNotice.accountName === "string" &&
                Array.isArray(candidate.emptyFileNotice.warnings),
            );
          }
          if (candidate.kind === "vault") {
            return Boolean(candidate.vaultBatch);
          }
          return Boolean(candidate.batch);
        });
      }
    } catch {
      this.items = [];
    }
    this.loaded = true;
    return this.items;
  }

  private async persist(): Promise<void> {
    await atomicWriteJson(this.filePath, this.items);
  }

  size(): number {
    return this.items.length;
  }

  private async upsertQueuedItem(
    id: string,
    payload: Pick<QueuedSyncItem, "kind" | "batch" | "vaultBatch" | "emptyFileNotice">,
    errorMessage: string,
    nowMs = Date.now(),
  ): Promise<QueuedSyncItem> {
    await this.load();
    const existing = this.items.find((item) => item.id === id);

    if (existing) {
      existing.kind = payload.kind;
      existing.batch = payload.batch;
      existing.vaultBatch = payload.vaultBatch;
      existing.emptyFileNotice = payload.emptyFileNotice;
      existing.attempts += 1;
      existing.lastError = errorMessage;
      existing.nextAttemptAt = nowMs + computeBackoffMs(existing.attempts);
      await this.persist();
      return existing;
    }

    const nextItem: QueuedSyncItem = {
      id,
      ...payload,
      attempts: 1,
      nextAttemptAt: nowMs + computeBackoffMs(1),
      lastError: errorMessage,
      queuedAt: nowMs,
    };
    this.items.push(nextItem);
    await this.persist();
    return nextItem;
  }

  async enqueue(batch: HashedSyncBatch, errorMessage: string, nowMs = Date.now()): Promise<QueuedSyncItem> {
    const id = `${batch.characterKey}:${batch.events[0]?.eventHash ?? batch.snapshots[0]?.snapshotHash ?? nowMs}`;
    return this.upsertQueuedItem(id, { kind: "batch", batch }, errorMessage, nowMs);
  }

  async enqueueVaultBatch(
    vaultBatch: AccountVaultBatch,
    errorMessage: string,
    nowMs = Date.now(),
  ): Promise<QueuedSyncItem> {
    const id = `vault:${vaultBatch.characterKey}`;
    return this.upsertQueuedItem(id, { kind: "vault", vaultBatch }, errorMessage, nowMs);
  }

  async enqueueEmptyFileNotice(
    accountName: string,
    warnings: string[],
    errorMessage: string,
    nowMs = Date.now(),
  ): Promise<QueuedSyncItem> {
    const id = `empty_file:${accountName}`;
    return this.upsertQueuedItem(
      id,
      { kind: "empty_file", emptyFileNotice: { accountName, warnings } },
      errorMessage,
      nowMs,
    );
  }

  async getDueItems(nowMs = Date.now()): Promise<QueuedSyncItem[]> {
    await this.load();
    return this.items.filter((item) => item.nextAttemptAt <= nowMs);
  }

  async markSucceeded(id: string): Promise<void> {
    await this.load();
    const next = this.items.filter((item) => item.id !== id);
    if (next.length !== this.items.length) {
      this.items = next;
      await this.persist();
    }
  }

  async markFailed(id: string, errorMessage: string, nowMs = Date.now()): Promise<void> {
    await this.load();
    const item = this.items.find((entry) => entry.id === id);
    if (!item) return;
    item.attempts += 1;
    item.lastError = errorMessage;
    item.nextAttemptAt = nowMs + computeBackoffMs(item.attempts);
    await this.persist();
  }
}

/**
 * Tracks `${characterId}:${eventHash}` screenshot commits locally so the watcher
 * does not re-upload already synced screenshots on every SavedVariables save.
 */
export class UploadedScreenshotTracker {
  private readonly filePath: string;
  private keys = new Set<string>();
  private loaded = false;

  constructor(backupRootDir: string) {
    this.filePath = path.join(backupRootDir, "uploaded-shots.json");
  }

  async load(): Promise<void> {
    if (this.loaded) return;
    try {
      const raw = await readFile(this.filePath, "utf8");
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) {
        this.keys = new Set(parsed.filter((k): k is string => typeof k === "string"));
      }
    } catch {
      this.keys = new Set();
    }
    this.loaded = true;
  }

  async has(characterId: string, eventHash: string): Promise<boolean> {
    await this.load();
    return this.keys.has(`${characterId}:${eventHash}`);
  }

  async add(characterId: string, eventHash: string): Promise<void> {
    await this.load();
    const key = `${characterId}:${eventHash}`;
    if (this.keys.has(key)) return;
    this.keys.add(key);
    await atomicWriteJson(this.filePath, Array.from(this.keys));
  }
}
