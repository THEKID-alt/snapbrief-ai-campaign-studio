import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Json } from "@/integrations/supabase/types";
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
    // Settings form always submits every field, so normalise blanks to null.
    const { error } = await context.supabase
      .from("profiles")
      .update({
        full_name: data.full_name ?? null,
        brand_name: data.brand_name ?? null,
        brand_description: data.brand_description ?? null,
        brand_website: data.brand_website ?? null,
        default_brand_tone: data.default_brand_tone ?? null,
        default_target_audience: data.default_target_audience ?? null,
      })
      .eq("id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** Brand Kit: the persistent brand truth injected into every generation. */
export const getBrandKit = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { brandKitSchema } = await import("./intelligence-schema");
    const { data, error } = await context.supabase
      .from("profiles")
      .select(
        "brand_kit, brand_name, brand_description, default_brand_tone, default_target_audience",
      )
      .eq("id", context.userId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    const kit = brandKitSchema.parse((data?.brand_kit ?? {}) as Record<string, unknown>);
    return {
      ...kit,
      brandName: kit.brandName || data?.brand_name || "",
      description: kit.description || data?.brand_description || "",
      tone: kit.tone || data?.default_brand_tone || "",
      audience: kit.audience || data?.default_target_audience || "",
    };
  });

export const saveBrandKit = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ brandKit: z.unknown() }).parse(input))
  .handler(async ({ data, context }) => {
    const { brandKitSchema } = await import("./intelligence-schema");
    const parsed = brandKitSchema.parse(data.brandKit);
    const { error } = await context.supabase
      .from("profiles")
      .update({ brand_kit: parsed as unknown as NonNullable<Json> })
      .eq("id", context.userId);
    if (error) throw new Error(error.message);
    return { brandKit: parsed };
  });
