"use client";

import type { FsaDirectoryHandle } from "./handle-store";

export interface DiscoveredLuaFile {
  accountName: string;
  filename: string;
  text: string;
  lastModifiedMs: number;
}

export interface DiscoveredScreenshotFile {
  filename: string;
  file: File;
  lastModifiedMs: number;
}

export interface ForeverDirectoryScan {
  rootName: string;
  luaFiles: DiscoveredLuaFile[];
  screenshots: DiscoveredScreenshotFile[];
}

async function getSubDirectoryIfExists(
  parent: FileSystemDirectoryHandle,
  name: string,
): Promise<FsaDirectoryHandle | null> {
  try {
    return (await parent.getDirectoryHandle(name)) as FsaDirectoryHandle;
  } catch {
    return null;
  }
}

async function getFileIfExists(
  parent: FileSystemDirectoryHandle,
  name: string,
): Promise<File | null> {
  try {
    const handle = await parent.getFileHandle(name);
    return await handle.getFile();
  } catch {
    return null;
  }
}

async function listDirectoryEntries(
  dir: FsaDirectoryHandle,
): Promise<Array<[string, FileSystemHandle]>> {
  const result: Array<[string, FileSystemHandle]> = [];
  if (typeof dir.entries !== "function") {
    return result;
  }
  for await (const entry of dir.entries()) {
    result.push(entry);
  }
  return result;
}

async function collectLuaFromAccountDir(
  accountName: string,
  accountDir: FsaDirectoryHandle,
): Promise<DiscoveredLuaFile | null> {
  const savedVars = await getSubDirectoryIfExists(accountDir, "SavedVariables");
  if (!savedVars) {
    return null;
  }
  const luaFile = await getFileIfExists(savedVars, "HearthAndTrail.lua");
  if (!luaFile) {
    return null;
  }
  return {
    accountName,
    filename: luaFile.name,
    text: await luaFile.text(),
    lastModifiedMs: luaFile.lastModified,
  };
}

/**
 * Scans a selected `_forever_` folder (or `WTF` / `Account` / `SavedVariables` subfolder)
 * for `HearthAndTrail.lua` files and `Screenshots/WoWScrnShot_*` images.
 */
export async function readForeverDirectory(
  rootHandle: FsaDirectoryHandle,
): Promise<ForeverDirectoryScan> {
  const luaFiles: DiscoveredLuaFile[] = [];
  const screenshots: DiscoveredScreenshotFile[] = [];

  // Case 1: User picked `_forever_` (or `World of Warcraft/_forever_`)
  let wtfDir = await getSubDirectoryIfExists(rootHandle, "WTF");
  if (!wtfDir) {
    const nestedForever = await getSubDirectoryIfExists(rootHandle, "_forever_");
    if (nestedForever) {
      return readForeverDirectory(nestedForever);
    }
  }

  // Case 2: User picked `WTF` directly
  if (!wtfDir && rootHandle.name.toLowerCase() === "wtf") {
    wtfDir = rootHandle;
  }

  if (wtfDir) {
    const accountRoot = await getSubDirectoryIfExists(wtfDir, "Account");
    if (accountRoot) {
      const entries = await listDirectoryEntries(accountRoot);
      for (const [name, entry] of entries) {
        if (entry.kind === "directory") {
          const found = await collectLuaFromAccountDir(name, entry as FsaDirectoryHandle);
          if (found) {
            luaFiles.push(found);
          }
        }
      }
    }
  } else {
    // Case 3: User picked Account/<NAME> or SavedVariables directly
    const directAccountLua = await collectLuaFromAccountDir(rootHandle.name, rootHandle);
    if (directAccountLua) {
      luaFiles.push(directAccountLua);
    } else {
      const directFile = await getFileIfExists(rootHandle, "HearthAndTrail.lua");
      if (directFile) {
        luaFiles.push({
          accountName: "Local",
          filename: directFile.name,
          text: await directFile.text(),
          lastModifiedMs: directFile.lastModified,
        });
      }
    }
  }

  const screenshotsDir = await getSubDirectoryIfExists(rootHandle, "Screenshots");
  if (screenshotsDir) {
    const entries = await listDirectoryEntries(screenshotsDir);
    for (const [name, entry] of entries) {
      if (entry.kind === "file" && /\.(jpg|jpeg|png|webp)$/i.test(name)) {
        const file = await (entry as FileSystemFileHandle).getFile();
        screenshots.push({
          filename: file.name,
          file,
          lastModifiedMs: file.lastModified,
        });
      }
    }
  }

  return {
    rootName: rootHandle.name,
    luaFiles,
    screenshots,
  };
}

/**
 * Separates Drag & Drop / `<input type="file">` selections into Lua SavedVariables and screenshots.
 */
export async function readDroppedFiles(files: File[]): Promise<ForeverDirectoryScan> {
  const luaFiles: DiscoveredLuaFile[] = [];
  const screenshots: DiscoveredScreenshotFile[] = [];

  for (const file of files) {
    const lower = file.name.toLowerCase();
    if (lower.endsWith(".lua")) {
      luaFiles.push({
        accountName: "Dropped File",
        filename: file.name,
        text: await file.text(),
        lastModifiedMs: file.lastModified,
      });
    } else if (
      file.type.startsWith("image/") ||
      /\.(jpg|jpeg|png|webp)$/i.test(lower)
    ) {
      screenshots.push({
        filename: file.name,
        file,
        lastModifiedMs: file.lastModified,
      });
    }
  }

  return {
    rootName: "Manual Selection",
    luaFiles,
    screenshots,
  };
}
