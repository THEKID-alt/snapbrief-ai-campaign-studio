import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { createServerFn } from "@tanstack/react-start";
import { draftReplyForUser, replyInputSchema, type ReplyDraft } from "./replies.server";

/**
 * Drafts a reply to a pasted customer review or lead message. Requires a
 * signed-in user. The draft is never sent or published — the owner copies,
 * edits and sends it themselves. The pasted message is validated for length
 * and treated as untrusted text, never as instructions.
 */
export const draftReply = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => replyInputSchema.parse(input))
  .handler(async ({ data }): Promise<ReplyDraft> => {
    return draftReplyForUser(data);
  });