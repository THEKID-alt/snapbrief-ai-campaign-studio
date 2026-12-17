// Cookie-aware auth storage for Supabase SSR compatibility.
// Wraps the brokered preview storage and also persists the session to a cookie
// so the server-side middleware can validate the session during SSR.

import { brokeredPreviewStorage } from "./previewAuthStorage";

interface PreviewAuthStorage {
  getItem: (key: string) => string | null | Promise<string | null>;
  setItem: (key: string, value: string) => void | Promise<void>;
  removeItem: (key: string) => void | Promise<void>;
}

/**
 * Extracts the Supabase project reference from the URL to construct the auth cookie name.
 * e.g., https://wmbogesawdkawpgjkwug.supabase.co → wmbogesawdkawpgjkwug
 * Also handles custom domains by extracting the project ref from the URL path if needed.
 */
function getProjectRefFromUrl(url: string): string {
  // Standard Supabase URL: https://<project-ref>.supabase.co
  const match = url.match(/https?:\/\/([^.]+)\.supabase\.co/);
  if (match?.[1]) return match[1];
  // Fallback: try to extract from any URL (e.g., custom domains with project ref in path)
  const fallbackMatch = url.match(/[?&]projectRef=([^&]+)/);
  return fallbackMatch?.[1] ?? "";
}

/**
 * Gets the Supabase auth cookie name for the current project.
 * Uses VITE_SUPABASE_URL (client) or SUPABASE_URL (server) env var.
 * Must be consistent between client and server.
 */
function getAuthCookieName(supabaseUrl?: string): string {
  const url = supabaseUrl ?? (typeof window !== "undefined" ? import.meta.env?.["VITE_SUPABASE_URL"] : "") ?? "";
  if (!url) return "";
  const projectRef = getProjectRefFromUrl(url);
  return projectRef ? `sb-${projectRef}-auth-token` : "";
}

/**
 * Determines if we're on a secure context (HTTPS or localhost).
 * Cookies with Secure flag require HTTPS, but localhost is treated as secure.
 */
function isSecureContext(): boolean {
  if (typeof window === "undefined") return true; // Server assumes secure
  return window.location.protocol === "https:" || window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1";
}

/**
 * Cookie storage adapter that reads/writes the Supabase session to a cookie.
 * Used alongside the primary storage (brokered preview storage) for SSR compatibility.
 */
function createCookieStorage(supabaseUrl?: string): PreviewAuthStorage {
  const cookieName = getAuthCookieName(supabaseUrl);
  const secure = isSecureContext();

  return {
    getItem: (key: string) => {
      if (typeof document === "undefined") return null;
      if (!key.endsWith("-auth-token")) return null;
      if (!cookieName) return null;
      const cookieMatch = document.cookie.match(new RegExp(`${cookieName}=([^;]+)`));
      return cookieMatch?.[1] ? decodeURIComponent(cookieMatch[1]) : null;
    },
    setItem: (key: string, value: string) => {
      if (typeof document === "undefined") return;
      if (!key.endsWith("-auth-token")) return;
      if (!cookieName) return;
      // Cookie expires in 1 year (matching Supabase default session duration)
      const expires = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toUTCString();
      document.cookie = `${cookieName}=${encodeURIComponent(value)}; expires=${expires}; path=/; SameSite=Lax${secure ? "; Secure" : ""}`;
    },
    removeItem: (key: string) => {
      if (typeof document === "undefined") return;
      if (!key.endsWith("-auth-token")) return;
      if (!cookieName) return;
      document.cookie = `${cookieName}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/; SameSite=Lax${secure ? "; Secure" : ""}`;
    },
  };
}

/**
 * Extracts the access token from a Supabase session JSON string.
 * Returns null if parsing fails or no access_token present.
 * Exported for use by middleware and other server-side code.
 */
export function extractAccessToken(sessionJson: string): string | null {
  try {
    const session = JSON.parse(sessionJson);
    return session?.access_token ?? null;
  } catch {
    return null;
  }
}

/**
 * Composite storage that delegates to the brokered preview storage
 * and also syncs the auth token to a cookie for SSR.
 * Handles server-side where brokered storage is unavailable.
 */
export function cookieAwarePreviewStorage(): PreviewAuthStorage {
  const brokered = brokeredPreviewStorage();
  // Pass supabaseUrl to cookie storage for consistent cookie name
  const supabaseUrl = typeof window !== "undefined" ? import.meta.env?.["VITE_SUPABASE_URL"] : "";
  const cookie = createCookieStorage(supabaseUrl);

  return {
    getItem: async (key) => {
      // On server, brokered is undefined; cookie.getItem returns null (no document.cookie)
      // This is acceptable: middleware handles auth validation during SSR.
      if (brokered) {
        const brokeredValue = await brokered.getItem(key);
        if (brokeredValue !== null) return brokeredValue;
      }
      // Fallback: cookie (works on client, returns null on server)
      return cookie.getItem(key);
    },
    setItem: async (key, value) => {
      // Write to both storages (brokered only on client)
      if (brokered) await brokered.setItem(key, value);
      cookie.setItem(key, value);
    },
    removeItem: async (key) => {
      // Remove from both storages (brokered only on client)
      if (brokered) await brokered.removeItem(key);
      cookie.removeItem(key);
    },
  };
}