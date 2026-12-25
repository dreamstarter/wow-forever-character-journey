import { createAdminSupabaseClient } from "./admin";

const MAX_BATCH_SIZE = 100;

/**
 * Generates short-lived signed URLs for Supabase Storage screenshot paths in batched calls.
 * Soft-fails per batch if signing is unavailable so public/SSR pages degrade gracefully.
 */
export async function signScreenshotPaths(
  paths: string[],
  expiresIn = 3600,
): Promise<Map<string, string>> {
  const uniquePaths = Array.from(new Set(paths.filter((p) => p.length > 0)));
  const signedByPath = new Map<string, string>();
  if (uniquePaths.length === 0) {
    return signedByPath;
  }

  try {
    const admin = createAdminSupabaseClient();
    for (let i = 0; i < uniquePaths.length; i += MAX_BATCH_SIZE) {
      const chunk = uniquePaths.slice(i, i + MAX_BATCH_SIZE);
      const { data } = await admin.storage.from("screenshots").createSignedUrls(chunk, expiresIn);
      for (const item of data ?? []) {
        if (item.path && item.signedUrl) {
          signedByPath.set(item.path, item.signedUrl);
        }
      }
    }
  } catch {
    // Gracefully degrade if storage signing is unavailable
  }

  return signedByPath;
}
