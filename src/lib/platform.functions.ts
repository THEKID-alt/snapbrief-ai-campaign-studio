import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Json } from "@/integrations/supabase/types";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { comparisonInputSchema } from "./comparison";
import { platformIdSchema } from "./platform-schema";

/**
 * Platform adaptation, cross-platform consistency, campaign health history,
 * the editable AI customer persona and saved hooks. Everything is persisted on
 * the owner's campaign row; nothing here fabricates AI output.
 */

const idInput = z.object({ id: z.string().uuid() });
const platformEnum = platformIdSchema;

/** Everything the platform/health/persona UI needs in one read. */
export const getPlatformState = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => idInput.parse(input))
  .handler(async ({ data, context }) => {
    const {
      platformAdaptationsSchema,
      consistencyCheckSchema,
      healthSchema,
      healthHistorySchema,
      savedHooksSchema,
    } = await import("./platform-schema");
    const { personaSchema } = await import("./intelligence-schema");

    const { data: row, error } = await context.supabase
      .from("campaigns")
      .select(
        "id, name, platform_adaptations, consistency_check, review_history, persona, persona_ai, persona_edited_at, saved_hooks",
      )
      .eq("id", data.id)
      .eq("user_id", context.userId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!row) throw new Error("Campaign not found");

    const adaptations = platformAdaptationsSchema.safeParse(row.platform_adaptations);
    const consistency = consistencyCheckSchema.safeParse(row.consistency_check);
    const history = healthHistorySchema.safeParse(row.review_history);
    const persona = personaSchema.safeParse(row.persona);
    const personaAi = personaSchema.safeParse(row.persona_ai);
    const hooks = savedHooksSchema.safeParse(row.saved_hooks);
    const items = history.success ? history.data.items : [];

    return {
      id: row.id,
      name: row.name,
      adaptations: adaptations.success ? adaptations.data.items : [],
      adaptationsUpdatedAt: adaptations.success ? adaptations.data.updatedAt : "",
      consistency: consistency.success && consistency.data.updatedAt ? consistency.data : null,
      health: (items[0] ? healthSchema.safeParse(items[0]) : null)?.success
        ? (items[0] ?? null)
        : null,
      healthHistory: items,
      persona: persona.success ? persona.data : null,
      personaAi: personaAi.success ? personaAi.data : null,
      personaEditedAt: row.persona_edited_at,
      savedHooks: hooks.success ? hooks.data.items : [],
    };
  });

/* ---------------- Platform adaptation ---------------- */

export const runPlatformAdaptations = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        id: z.string().uuid(),
        platforms: z.array(platformEnum).min(1).max(8),
        instruction: z.string().max(1000).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { campaignContext } = await import("./ai/context.server");
    const { adaptForPlatform } = await import("./ai/platform.server");
    const { normalizePlatformAdaptation, platformAdaptationsSchema } =
      await import("./platform-schema");
    const { aiErrorMessage } = await import("./ai/generator.server");

    const { campaign, ctx } = await campaignContext(context.supabase, data.id, context.userId);
    const { data: sections } = await context.supabase
      .from("campaign_sections")
      .select("section_type, content")
      .eq("campaign_id", data.id)
      .eq("user_id", context.userId);

    const existing = platformAdaptationsSchema.safeParse(campaign.platform_adaptations);
    const kept = existing.success ? existing.data.items : [];

    try {
      const produced = [];
      for (const platform of data.platforms) {
        const { adaptation } = await adaptForPlatform(ctx, {
          platform,
          ...(data.instruction ? { instruction: data.instruction } : {}),
          sections: (sections ?? []).map((s) => ({ type: s.section_type, content: s.content })),
        });
        produced.push(normalizePlatformAdaptation({ ...adaptation, platform, edited: false }));
      }

      const merged = [
        ...kept.filter((item) => !data.platforms.includes(item.platform)),
        ...produced,
      ];
      const value = platformAdaptationsSchema.parse({
        items: merged,
        updatedAt: new Date().toISOString(),
      });
      const { error } = await context.supabase
        .from("campaigns")
        .update({ platform_adaptations: value as unknown as Json })
        .eq("id", data.id)
        .eq("user_id", context.userId);
      if (error) throw new Error(error.message);
      return value.items;
    } catch (error) {
      throw new Error(aiErrorMessage(error));
    }
  });

export const savePlatformAdaptation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ id: z.string().uuid(), adaptation: z.unknown() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { normalizePlatformAdaptation, platformAdaptationsSchema } =
      await import("./platform-schema");
    const now = new Date().toISOString();
    const incoming = normalizePlatformAdaptation({
      ...(data.adaptation as Record<string, unknown>),
      edited: true,
      updatedAt: now,
    });

    const { data: row, error: loadError } = await context.supabase
      .from("campaigns")
      .select("platform_adaptations")
      .eq("id", data.id)
      .eq("user_id", context.userId)
      .maybeSingle();
    if (loadError) throw new Error(loadError.message);
    if (!row) throw new Error("Campaign not found");

    const parsed = platformAdaptationsSchema.safeParse(row.platform_adaptations);
    const items = parsed.success ? parsed.data.items : [];
    const next = items.some((item) => item.platform === incoming.platform)
      ? items.map((item) => (item.platform === incoming.platform ? incoming : item))
      : [...items, incoming];

    const value = platformAdaptationsSchema.parse({
      items: next,
      updatedAt: now,
    });
    const { error } = await context.supabase
      .from("campaigns")
      .update({ platform_adaptations: value as unknown as Json, updated_at: now })
      .eq("id", data.id)
      .eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    return value.items;
  });

/** AI rewrite of one stored adaptation (also used to fix a consistency issue). */
export const improveAdaptationFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        id: z.string().uuid(),
        platform: platformEnum,
        instruction: z.string().min(2).max(1000),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { campaignContext } = await import("./ai/context.server");
    const { improveAdaptation } = await import("./ai/platform.server");
    const { normalizePlatformAdaptation, platformAdaptationsSchema } =
      await import("./platform-schema");
    const { aiErrorMessage } = await import("./ai/generator.server");

    const { campaign, ctx } = await campaignContext(context.supabase, data.id, context.userId);
    const parsed = platformAdaptationsSchema.safeParse(campaign.platform_adaptations);
    const current = parsed.success
      ? parsed.data.items.find((item) => item.platform === data.platform)
      : undefined;
    if (!current) throw new Error("Generate this platform adaptation first.");

    try {
      const { adaptation } = await improveAdaptation(ctx, {
        current,
        instruction: data.instruction,
      });
      const next = normalizePlatformAdaptation({
        ...adaptation,
        platform: data.platform,
        edited: false,
      });
      const value = platformAdaptationsSchema.parse({
        items: (parsed.success ? parsed.data.items : []).map((item) =>
          item.platform === data.platform ? next : item,
        ),
        updatedAt: new Date().toISOString(),
      });
      const { error } = await context.supabase
        .from("campaigns")
        .update({ platform_adaptations: value as unknown as Json })
        .eq("id", data.id)
        .eq("user_id", context.userId);
      if (error) throw new Error(error.message);
      return value.items;
    } catch (error) {
      throw new Error(aiErrorMessage(error));
    }
  });

/* ---------------- Cross-platform consistency ---------------- */

export const runConsistencyCheck = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => idInput.parse(input))
  .handler(async ({ data, context }) => {
    const { campaignContext } = await import("./ai/context.server");
    const { checkConsistency } = await import("./ai/platform.server");
    const { platformAdaptationsSchema } = await import("./platform-schema");
    const { aiErrorMessage } = await import("./ai/generator.server");

    const { campaign, ctx } = await campaignContext(context.supabase, data.id, context.userId);
    const parsed = platformAdaptationsSchema.safeParse(campaign.platform_adaptations);
    const items = parsed.success ? parsed.data.items : [];
    if (items.length < 2)
      throw new Error("Generate at least two platform adaptations before checking consistency.");

    try {
      const { check } = await checkConsistency(ctx, { adaptations: items });
      const { error } = await context.supabase
        .from("campaigns")
        .update({ consistency_check: check as unknown as Json })
        .eq("id", data.id)
        .eq("user_id", context.userId);
      if (error) throw new Error(error.message);
      return check;
    } catch (error) {
      throw new Error(aiErrorMessage(error));
    }
  });

/* ---------------- Campaign health ---------------- */

export const runCampaignHealth = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => idInput.parse(input))
  .handler(async ({ data, context }) => {
    const { campaignContext } = await import("./ai/context.server");
    const { reviewHealth } = await import("./ai/platform.server");
    const { healthHistorySchema, platformAdaptationsSchema } = await import("./platform-schema");
    const { aiErrorMessage } = await import("./ai/generator.server");

    const { campaign, ctx } = await campaignContext(context.supabase, data.id, context.userId);
    const [sectionsResult, assetsResult] = await Promise.all([
      context.supabase
        .from("campaign_sections")
        .select("section_type, content, is_demo")
        .eq("campaign_id", data.id)
        .eq("user_id", context.userId),
      context.supabase
        .from("campaign_assets")
        .select("kind, name, status")
        .eq("campaign_id", data.id)
        .eq("user_id", context.userId),
    ]);
    if (sectionsResult.error) throw new Error(sectionsResult.error.message);
    if (assetsResult.error) throw new Error(assetsResult.error.message);

    const list = sectionsResult.data ?? [];
    if (list.length === 0) throw new Error("Generate the campaign before running a health review.");

    const adaptations = platformAdaptationsSchema.safeParse(campaign.platform_adaptations);

    try {
      const { health } = await reviewHealth(ctx, {
        sections: list.map((s) => ({
          type: s.section_type,
          content: s.content,
          isDemo: s.is_demo,
        })),
        assets: (assetsResult.data ?? []).map((a) => ({
          kind: a.kind,
          name: a.name,
          status: a.status,
        })),
        adaptations: adaptations.success ? adaptations.data.items : [],
        hasPlan: Boolean(campaign.production_plan),
      });

      const previous = healthHistorySchema.safeParse(campaign.review_history);
      const history = healthHistorySchema.parse({
        items: [health, ...(previous.success ? previous.data.items : [])].slice(0, 20),
      });

      const { error } = await context.supabase
        .from("campaigns")
        .update({ review_history: history as unknown as Json })
        .eq("id", data.id)
        .eq("user_id", context.userId);
      if (error) throw new Error(error.message);
      return { health, history: history.items };
    } catch (error) {
      throw new Error(aiErrorMessage(error));
    }
  });

/* ---------------- AI customer persona ---------------- */

/** Generates the persona and keeps the AI original separately from owner edits. */
export const generatePersona = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ id: z.string().uuid(), keepEdits: z.boolean().default(true) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { campaignContext } = await import("./ai/context.server");
    const { buildPersona } = await import("./ai/director.server");
    const { personaSchema } = await import("./intelligence-schema");
    const { aiErrorMessage } = await import("./ai/generator.server");

    const { campaign, ctx } = await campaignContext(context.supabase, data.id, context.userId);
    try {
      const generated = await buildPersona(ctx);
      const existing = personaSchema.safeParse(campaign.persona);
      const ownerEdited = Boolean(campaign.persona_edited_at) && existing.success;

      // Owner edits win: their non-empty fields are preserved unless they ask
      // for a clean regeneration.
      const merged =
        data.keepEdits && ownerEdited
          ? personaSchema.parse({
              ...generated,
              ...Object.fromEntries(
                Object.entries(existing.data).filter(([, value]) =>
                  Array.isArray(value) ? value.length > 0 : Boolean(value),
                ),
              ),
            })
          : generated;

      const { error } = await context.supabase
        .from("campaigns")
        .update({
          persona: merged as unknown as Json,
          persona_ai: generated as unknown as Json,
        })
        .eq("id", data.id)
        .eq("user_id", context.userId);
      if (error) throw new Error(error.message);
      return { persona: merged, generated };
    } catch (error) {
      throw new Error(aiErrorMessage(error));
    }
  });

/** Saves the owner's persona edits — these take precedence over generated values. */
export const savePersona = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ id: z.string().uuid(), persona: z.unknown() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { personaSchema } = await import("./intelligence-schema");
    const persona = personaSchema.parse(data.persona);
    const { error } = await context.supabase
      .from("campaigns")
      .update({ persona: persona as unknown as Json, persona_edited_at: new Date().toISOString() })
      .eq("id", data.id)
      .eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    return persona;
  });

/** Restores the last AI-generated persona, discarding owner edits. */
export const resetPersona = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => idInput.parse(input))
  .handler(async ({ data, context }) => {
    const { personaSchema } = await import("./intelligence-schema");
    const { data: row, error: loadError } = await context.supabase
      .from("campaigns")
      .select("persona_ai")
      .eq("id", data.id)
      .eq("user_id", context.userId)
      .maybeSingle();
    if (loadError) throw new Error(loadError.message);
    const parsed = personaSchema.safeParse(row?.persona_ai);
    if (!parsed.success) throw new Error("There is no generated persona to restore yet.");

    const { error } = await context.supabase
      .from("campaigns")
      .update({ persona: parsed.data as unknown as Json, persona_edited_at: null })
      .eq("id", data.id)
      .eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    return parsed.data;
  });

/* ---------------- Saved hooks ---------------- */

export const saveHook = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        id: z.string().uuid(),
        hook: z.string().min(2).max(400),
        why: z.string().max(600).default(""),
        style: z.string().max(120).default(""),
        channel: z.string().max(120).default(""),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { savedHooksSchema } = await import("./platform-schema");
    const { data: row, error: loadError } = await context.supabase
      .from("campaigns")
      .select("saved_hooks")
      .eq("id", data.id)
      .eq("user_id", context.userId)
      .maybeSingle();
    if (loadError) throw new Error(loadError.message);
    if (!row) throw new Error("Campaign not found");

    const parsed = savedHooksSchema.safeParse(row.saved_hooks);
    const items = parsed.success ? parsed.data.items : [];
    if (items.some((item) => item.hook.trim() === data.hook.trim())) return items;

    const value = savedHooksSchema.parse({
      items: [
        {
          id: `sh_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
          hook: data.hook,
          why: data.why,
          style: data.style,
          channel: data.channel,
          savedAt: new Date().toISOString(),
        },
        ...items,
      ].slice(0, 50),
    });
    const { error } = await context.supabase
      .from("campaigns")
      .update({ saved_hooks: value as unknown as Json })
      .eq("id", data.id)
      .eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    return value.items;
  });

export const deleteSavedHook = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ id: z.string().uuid(), hookId: z.string().max(60) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { savedHooksSchema } = await import("./platform-schema");
    const { data: row, error: loadError } = await context.supabase
      .from("campaigns")
      .select("saved_hooks")
      .eq("id", data.id)
      .eq("user_id", context.userId)
      .maybeSingle();
    if (loadError) throw new Error(loadError.message);
    const parsed = savedHooksSchema.safeParse(row?.saved_hooks);
    const value = savedHooksSchema.parse({
      items: (parsed.success ? parsed.data.items : []).filter((item) => item.id !== data.hookId),
    });
    const { error } = await context.supabase
      .from("campaigns")
      .update({ saved_hooks: value as unknown as Json })
      .eq("id", data.id)
      .eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    return value.items;
  });

/* ---------------- A/B comparison ---------------- */

export const listComparisons = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => idInput.parse(input))
  .handler(async ({ data, context }) => {
    const { comparisonsSchema } = await import("./platform-schema");
    const { data: row, error } = await context.supabase
      .from("campaigns")
      .select("comparisons")
      .eq("id", data.id)
      .eq("user_id", context.userId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!row) throw new Error("Campaign not found");
    return comparisonsSchema.parse(row.comparisons ?? { items: [] }).items;
  });

/** Creates or updates a comparison (winner + notes) against the campaign. */
export const saveComparison = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => comparisonInputSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { buildComparisonSave, resolveComparisonVariations } = await import("./comparison");
    const { variationsSchema } = await import("./production-schema");
    const { data: row, error: loadError } = await context.supabase
      .from("campaigns")
      .select("comparisons, variations")
      .eq("id", data.id)
      .eq("user_id", context.userId)
      .maybeSingle();
    if (loadError) throw new Error(loadError.message);
    if (!row) throw new Error("Campaign not found");

    const input =
      data.kind === "variation"
        ? resolveComparisonVariations(data, variationsSchema.parse(row.variations).items)
        : data;
    const now = new Date().toISOString();
    const value = buildComparisonSave(row.comparisons, input, `cmp_${crypto.randomUUID()}`, now);
    const { error } = await context.supabase
      .from("campaigns")
      .update({ comparisons: value as unknown as Json })
      .eq("id", data.id)
      .eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    return value.items;
  });

export const deleteComparison = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ id: z.string().uuid(), comparisonId: z.string().max(60) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { comparisonsSchema } = await import("./platform-schema");
    const { data: row, error: loadError } = await context.supabase
      .from("campaigns")
      .select("comparisons")
      .eq("id", data.id)
      .eq("user_id", context.userId)
      .maybeSingle();
    if (loadError) throw new Error(loadError.message);
    if (!row) throw new Error("Campaign not found");
    const parsed = comparisonsSchema.parse(row.comparisons ?? { items: [] });
    const value = comparisonsSchema.parse({
      items: parsed.items.filter((item) => item.id !== data.comparisonId),
    });
    const { error } = await context.supabase
      .from("campaigns")
      .update({ comparisons: value as unknown as Json })
      .eq("id", data.id)
      .eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    return value.items;
  });
