import { mkdir, rename, writeFile } from "node:fs/promises";
import path from "node:path";

/**
 * Atomically writes text content to `filePath` via a temp file + rename.
 */
export async function atomicWriteText(
  filePath: string,
  content: string,
  suffix = "tmp",
): Promise<void> {
  await mkdir(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.${suffix}`;
  await writeFile(tmpPath, content, "utf8");
  await rename(tmpPath, filePath);
}

/**
 * Atomically writes pretty-printed JSON to `filePath` via a temp file + rename.
 */
export async function atomicWriteJson(filePath: string, data: unknown): Promise<void> {
  await atomicWriteText(filePath, JSON.stringify(data, null, 2), "tmp");
}
