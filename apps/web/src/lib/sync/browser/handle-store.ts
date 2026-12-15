"use client";

const DB_NAME = "hearth-and-trail-fsa";
const STORE_NAME = "handles";
const FOREVER_DIR_KEY = "forever_dir";

export interface FsaDirectoryHandle extends FileSystemDirectoryHandle {
  queryPermission?: (descriptor?: { mode?: "read" | "readwrite" }) => Promise<PermissionState>;
  requestPermission?: (descriptor?: { mode?: "read" | "readwrite" }) => Promise<PermissionState>;
  entries?: () => AsyncIterableIterator<[string, FileSystemHandle]>;
}

declare global {
  interface Window {
    showDirectoryPicker?: (options?: {
      id?: string;
      mode?: "read" | "readwrite";
    }) => Promise<FsaDirectoryHandle>;
  }
}

export function isFileSystemAccessSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.showDirectoryPicker === "function" &&
    typeof indexedDB !== "undefined"
  );
}

function openHandleDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Failed to open IndexedDB."));
  });
}

export async function saveDirectoryHandle(handle: FsaDirectoryHandle): Promise<void> {
  const db = await openHandleDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).put(handle, FOREVER_DIR_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("Failed to store directory handle."));
  });
  db.close();
}

export async function loadDirectoryHandle(): Promise<FsaDirectoryHandle | null> {
  if (typeof indexedDB === "undefined") {
    return null;
  }
  const db = await openHandleDb();
  const result = await new Promise<FsaDirectoryHandle | null>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const req = tx.objectStore(STORE_NAME).get(FOREVER_DIR_KEY);
    req.onsuccess = () => resolve((req.result as FsaDirectoryHandle | undefined) ?? null);
    req.onerror = () => reject(req.error ?? new Error("Failed to read directory handle."));
  });
  db.close();
  return result;
}

export async function clearDirectoryHandle(): Promise<void> {
  if (typeof indexedDB === "undefined") {
    return;
  }
  const db = await openHandleDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).delete(FOREVER_DIR_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("Failed to clear directory handle."));
  });
  db.close();
}

export async function verifyDirectoryPermission(
  handle: FsaDirectoryHandle,
  mode: "read" | "readwrite" = "read",
): Promise<boolean> {
  if (typeof handle.queryPermission !== "function") {
    return true;
  }

  const current = await handle.queryPermission({ mode });
  if (current === "granted") {
    return true;
  }

  if (typeof handle.requestPermission === "function") {
    const requested = await handle.requestPermission({ mode });
    return requested === "granted";
  }

  return false;
}
