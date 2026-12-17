// Server functions for authentication.
// These are called via RPC from the client and directly during SSR.

import { createServerFn } from "@tanstack/react-start";
import { validateAuthServer } from "./auth.server";

/**
 * Validates the current user's session.
 * During SSR: reads the auth cookie from the request.
 * During client navigation: reads the Authorization header (attached by attachSupabaseAuth).
 * Returns the user ID if authenticated, throws an error that triggers redirect if not.
 */
export const validateAuth = createServerFn({ method: "GET" })
  .validator(() => undefined)
  .handler(async () => {
    return validateAuthServer();
  });