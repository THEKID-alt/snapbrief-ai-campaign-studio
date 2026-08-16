import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

/** Profile + brand defaults. Used to prefill new campaign briefs. */

export const getProfile = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("profiles")
      .select("*")
      .eq("id", context.userId)
      .maybeSingle();
    if (error) throw new Error(error.message);

    if (!data) {
      // Safety net if the signup trigger did not run (e.g. pre-existing user).
      const { data: created, error: insertError } = await context.supabase
        .from("profiles")
        .insert({ id: context.userId, email: (context.claims as { email?: string }).email ?? null })
        .select("*")
        .single();
      if (insertError) throw new Error(insertError.message);
      return created;
    }
    return data;
  });

export const updateProfile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        full_name: z.string().max(120).nullable().optional(),
        brand_name: z.string().max(120).nullable().optional(),
        brand_description: z.string().max(2000).nullable().optional(),
        brand_website: z.string().max(300).nullable().optional(),
        default_brand_tone: z.string().max(120).nullable().optional(),
        default_target_audience: z.string().max(1000).nullable().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    // Drop undefined keys so partial updates satisfy exactOptionalPropertyTypes.
    const patch = Object.fromEntries(
      Object.entries(data).filter(([, value]) => value !== undefined),
    ) as Record<string, string | null>;
    const { error } = await context.supabase
      .from("profiles")
      .update(patch)
      .eq("id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
