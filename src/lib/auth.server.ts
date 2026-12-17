// Server-only authentication utilities.
// This module MUST only be imported by server functions, never by client components.
// It reads the Supabase auth cookie from the request and validates the session.

import { getRequest } from "@tanstack/react-start/server";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { extractAccessToken } from "@/integrations/supabase/cookieAuthStorage";

function isNewSupabaseApiKey(value: string): boolean {
  return value.startsWith("sb_publishable_") || value.startsWith("sb_secret_");
}

function createSupabaseFetch(supabaseKey: string): typeof fetch {
  return (input, init) => {
    const headers = new Headers(
      typeof Request !== "undefined" && input instanceof Request ? input.headers : undefined,
    );
    if (init?.headers) {
      new Headers(init.headers).forEach((value, key) => headers.set(key, value));
    }
    if (isNewSupabaseApiKey(supabaseKey) && headers.get("Authorization") === `Bearer ${supabaseKey}`) {
      headers.delete("Authorization");
    }
    headers.set("apikey", supabaseKey);
    return fetch(input, { ...init, headers });
  };
}

function getProjectRefFromUrl(url: string): string {
  const match = url.match(/https?:\/\/([^.]+)\.supabase\.co/);
  if (match?.[1]) return match[1];
  const fallbackMatch = url.match(/[?&]projectRef=([^&]+)/);
  return fallbackMatch?.[1] ?? "";
}

/**
 * Validates the Supabase session from the request cookie (SSR) or Authorization header (RPC).
 * Returns the user ID if valid, throws an error if invalid.
 * This function MUST only be called from a server function context.
 */
export async function validateAuthServer(): Promise<{ userId: string }> {
  const SUPABASE_URL = process.env["SUPABASE_URL"];
  const SUPABASE_PUBLISHABLE_KEY = process.env["SUPABASE_PUBLISHABLE_KEY"];

  if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) {
    throw new Error("Missing Supabase environment variables");
  }

  const request = getRequest();

  if (!request?.headers) {
    throw new Error("No request headers available");
  }

  // Try to get token from Authorization header (RPC calls from client)
  const authHeader = request.headers.get("authorization");
  let accessToken: string | null = null;

  if (authHeader?.startsWith("Bearer ")) {
    accessToken = authHeader.slice(7);
  }

  // If no Authorization header, try to read from cookie (SSR)
  if (!accessToken) {
    const projectRef = getProjectRefFromUrl(SUPABASE_URL);
    const cookieName = `sb-${projectRef}-auth-token`;
    const cookieHeader = request.headers.get("cookie") ?? "";
    const cookieMatch = cookieHeader.match(new RegExp(`${cookieName}=([^;]+)`));
    const sessionJson = cookieMatch?.[1];

    if (sessionJson) {
      accessToken = extractAccessToken(decodeURIComponent(sessionJson));
    }
  }

  if (!accessToken) {
    throw new Error("No valid session found");
  }

  // Validate the token with Supabase
  const supabase = createClient<Database>(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    global: {
      fetch: createSupabaseFetch(SUPABASE_PUBLISHABLE_KEY),
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
    auth: {
      storage: undefined,
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  const { data, error } = await supabase.auth.getClaims(accessToken);

  if (error || !data?.claims?.sub) {
    throw new Error("Invalid or expired session");
  }

  return { userId: data.claims.sub };
}