import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { validateAuth } from "@/lib/auth.functions";

/**
 * Validates the user session by calling the validateAuth server function.
 * During SSR: the server function executes on the server and reads the auth cookie from the request.
 * During client navigation: the server function is called via RPC with the Authorization header.
 * Throws redirect to /auth if not authenticated.
 */
async function validateAuthLoader(): Promise<{ userId: string }> {
  try {
    // During SSR, this calls the handler directly on the server.
    // During client navigation, this makes an RPC call via the server function's client wrapper.
    const result = await validateAuth({ data: undefined });
    return { userId: result.userId };
  } catch (error) {
    console.debug("[_authenticated] Auth validation failed:", error instanceof Error ? error.message : String(error));
    throw redirect({ to: "/auth" });
  }
}

export const Route = createFileRoute("/_authenticated")({
  beforeLoad: validateAuthLoader,
  component: () => <Outlet />,
});