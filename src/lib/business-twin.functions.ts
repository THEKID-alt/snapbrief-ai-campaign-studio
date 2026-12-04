import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Json } from "@/integrations/supabase/types";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import {
  prefillBusinessTwinFromProfile,
  sanitizeBusinessTwin,
  type BusinessTwin,
} from "./business-twin-schema";

export type BusinessTwinResponse = {
  twin: BusinessTwin;
  persisted: boolean;
  updatedAt: string | null;
};

/** Loads the authenticated user's persistent Business Twin, or prefills a draft from Profile/Brand Kit. */
export const getBusinessTwin = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<BusinessTwinResponse> => {
    const { data, error } = await context.supabase
      .from("business_twins")
      .select("*")
      .eq("user_id", context.userId)
      .maybeSingle();
    if (error) throw new Error(error.message);

    if (data) {
      const twin = sanitizeBusinessTwin({
        businessProfile: data.business_profile,
        audienceProfile: data.audience_profile,
        positioning: data.positioning,
        competitors: data.competitors,
        marketInsights: data.market_insights,
        evidenceSources: data.evidence_sources,
      });
      return { twin, persisted: true, updatedAt: data.updated_at };
    }

    const { data: profile, error: profileError } = await context.supabase
      .from("profiles")
      .select(
        "brand_name, brand_description, brand_website, default_brand_tone, default_target_audience, brand_kit",
      )
      .eq("id", context.userId)
      .maybeSingle();
    if (profileError) throw new Error(profileError.message);

    return {
      twin: prefillBusinessTwinFromProfile(profile),
      persisted: false,
      updatedAt: null,
    };
  });

/** Validates and persists the authenticated user's Business Twin. */
export const saveBusinessTwin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ twin: z.unknown() }).parse(input))
  .handler(async ({ data, context }): Promise<BusinessTwinResponse> => {
    const clean = sanitizeBusinessTwin(data.twin);

    // Ensure the parent profile row exists (safety net for accounts without a profile row).
    const { data: existingProfile, error: profileReadError } = await context.supabase
      .from("profiles")
      .select("id")
      .eq("id", context.userId)
      .maybeSingle();
    if (profileReadError) throw new Error(profileReadError.message);
    if (!existingProfile) {
      const { error: insertProfileError } = await context.supabase
        .from("profiles")
        .insert({ id: context.userId, email: (context.claims as { email?: string }).email ?? null });
      if (insertProfileError) throw new Error(insertProfileError.message);
    }

    const { data: saved, error } = await context.supabase
      .from("business_twins")
      .upsert(
        {
          user_id: context.userId,
            business_profile: clean.businessProfile as unknown as NonNullable<Json>,
            audience_profile: clean.audienceProfile as unknown as NonNullable<Json>,
            positioning: clean.positioning as unknown as NonNullable<Json>,
            competitors: clean.competitors as unknown as NonNullable<Json>,
            market_insights: clean.marketInsights as unknown as NonNullable<Json>,
            evidence_sources: clean.evidenceSources as unknown as NonNullable<Json>,
        },
        { onConflict: "user_id" },
      )
      .select("updated_at")
      .single();
    if (error) throw new Error(error.message);

    return { twin: clean, persisted: true, updatedAt: saved.updated_at };
  });