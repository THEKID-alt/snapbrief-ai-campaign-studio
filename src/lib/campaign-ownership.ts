/**
 * Pure ownership validation helpers shared by campaign server functions and unit tests.
 */

/**
 * Verifies that a Supabase storage path is strictly scoped under `userId/`
 * with no traversal segments, backslashes, or null bytes.
 */
export function isOwnedStoragePath(storagePath: string, userId: string): boolean {
  if (!userId || !storagePath) return false;
  if (storagePath.includes("\\") || storagePath.includes("\0")) return false;
  const segments = storagePath.split("/");
  if (segments.length < 2) return false;
  if (segments[0] !== userId) return false;
  return segments.every((segment) => segment.length > 0 && segment !== "." && segment !== "..");
}
