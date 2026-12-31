import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { createServerFn } from "@tanstack/react-start";
import {
  localiseForUser,
  localiseInputSchema,
  type LocalisedDraft,
} from "./localise.server";

/**
 * Produces a localised draft of pasted marketing copy for a chosen market and
 * language. Requires a signed-in user. The result is a suggestion that must be
 * reviewed by a native speaker — nothing is published or scheduled, and the
 * pasted text is treated as untrusted data, never as instructions.
 */
export const localiseCopy = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => localiseInputSchema.parse(input))
  .handler(async ({ data }): Promise<LocalisedDraft> => {
    return localiseForUser(data);
  });