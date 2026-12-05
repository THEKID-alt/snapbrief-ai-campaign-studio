import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Json } from "@/integrations/supabase/types";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { planTextFieldSchema, variationCountSchema } from "./production-schema";

/**
 * AI Director (production plan), Commercial Builder readiness, Creative Lab
 * variations and Hook Lab — all persisted on the campaign row so they survive
 * reloads. Every AI call goes through the existing Gemini/MarketingDirector
 * layer; nothing here fabricates media or provider results.
 */

const idInput = z.object({ id: z.string().uuid() });

/** Persisted director/lab state for a campaign (plan, variations, hooks). */
export const getLabState = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => idInput.parse(input))
  .handler(async ({ data, context }) => {
    const { productionPlanSchema, variationsSchema, hooksSchema } =
      await import("./production-schema");
    const { data: row, error } = await context.supabase
      .from("campaigns")
      .select(
        "id, name, status, production_plan, variations, selected_variation_id, hooks, brief, creative_bible, selected_angle, asset_plan, generated_at",
      )
      .eq("id", data.id)
      .eq("user_id", context.userId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!row) throw new Error("Campaign not found");

    const plan = row.production_plan ? productionPlanSchema.safeParse(row.production_plan) : null;
    const variations = row.variations ? variationsSchema.safeParse(row.variations) : null;
    const hooks = row.hooks ? hooksSchema.safeParse(row.hooks) : null;

    return {
      id: row.id,
      name: row.name,
      status: row.status,
      plan: plan?.success ? plan.data : null,
      variations: variations?.success ? variations.data : null,
      selectedVariationId: row.selected_variation_id ?? null,
      hooks: hooks?.success ? hooks.data : null,
      hasBrief: Boolean(row.brief),
      hasCreativeBible: Boolean(row.creative_bible),
      selectedAngle: row.selected_angle ?? null,
      hasAssetPlan: Boolean(row.asset_plan),
      generatedAt: row.generated_at,
    };
  });

/* ---------------- AI Director ---------------- */

export const runProductionPlan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        id: z.string().uuid(),
        durationSeconds: z.number().int().min(1).max(120),
        aspectRatio: z.string().max(10),
        instruction: z.string().max(1000).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { campaignContext } = await import("./ai/context.server");
    const { buildProductionPlan } = await import("./ai/production.server");
    const { aiErrorMessage } = await import("./ai/generator.server");

    const { ctx } = await campaignContext(context.supabase, data.id, context.userId);
    try {
      const { plan } = await buildProductionPlan(ctx, {
        durationSeconds: data.durationSeconds,
        aspectRatio: data.aspectRatio,
        ...(data.instruction ? { instruction: data.instruction } : {}),
      });
      const { error } = await context.supabase
        .from("campaigns")
        .update({ production_plan: plan as unknown as Json })
        .eq("id", data.id)
        .eq("user_id", context.userId);
      if (error) throw new Error(error.message);
      return plan;
    } catch (error) {
      throw new Error(aiErrorMessage(error));
    }
  });

export const regeneratePlanSection = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        id: z.string().uuid(),
        part: z.enum(["hook", "script", "storyboard", "shotList", "sound", "cta"]),
        instruction: z.string().max(1000).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { campaignContext } = await import("./ai/context.server");
    const { regeneratePlanPart } = await import("./ai/production.server");
    const { productionPlanSchema } = await import("./production-schema");
    const { aiErrorMessage } = await import("./ai/generator.server");

    const { campaign, ctx } = await campaignContext(context.supabase, data.id, context.userId);
    const parsed = productionPlanSchema.safeParse(campaign.production_plan);
    if (!parsed.success) throw new Error("Generate the production plan first.");

    try {
      const plan = await regeneratePlanPart(ctx, {
        plan: parsed.data,
        part: data.part,
        ...(data.instruction ? { instruction: data.instruction } : {}),
      });
      const { error } = await context.supabase
        .from("campaigns")
        .update({ production_plan: plan as unknown as Json })
        .eq("id", data.id)
        .eq("user_id", context.userId);
      if (error) throw new Error(error.message);
      return plan;
    } catch (error) {
      throw new Error(aiErrorMessage(error));
    }
  });

/**
 * Per-field "Make it better" for the production plan. Extends the
 * regeneratePlanSection pattern (same auth middleware + owner-scoped campaign
 * lookup) but returns a suggestion WITHOUT persisting it, so the owner can
 * Apply or Discard in the editor and unsaved edits are never overwritten.
 */
export const suggestPlanFieldImprovement = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        id: z.string().uuid(),
        field: planTextFieldSchema,
        currentValue: z.string().max(8000),
        instruction: z.string().max(1000).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { campaignContext } = await import("./ai/context.server");
    const { improvePlanField } = await import("./ai/production.server");
    const { productionPlanSchema } = await import("./production-schema");
    const { aiErrorMessage } = await import("./ai/generator.server");

    const { campaign, ctx } = await campaignContext(context.supabase, data.id, context.userId);
    const parsed = productionPlanSchema.safeParse(campaign.production_plan);
    if (!parsed.success) throw new Error("Generate the production plan first.");
    if (!data.currentValue.trim()) throw new Error("Write something in this field first.");

    try {
      const result = await improvePlanField(ctx, {
        plan: parsed.data,
        field: data.field,
        currentValue: data.currentValue,
        ...(data.instruction ? { instruction: data.instruction } : {}),
      });
      return { field: data.field, suggestion: result.suggestion, model: result.model };
    } catch (error) {
      throw new Error(aiErrorMessage(error));
    }
  });

export const saveProductionPlan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ id: z.string().uuid(), plan: z.unknown() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { productionPlanSchema } = await import("./production-schema");
    const plan = productionPlanSchema.parse({
      ...(data.plan as Record<string, unknown>),
      updatedAt: new Date().toISOString(),
    });
    const { error } = await context.supabase
      .from("campaigns")
      .update({ production_plan: plan as unknown as Json })
      .eq("id", data.id)
      .eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    return plan;
  });

/* ---------------- Commercial Builder ---------------- */

/** Real completion state for every builder step, from stored data + providers. */
export const getBuilderState = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => idInput.parse(input))
  .handler(async ({ data, context }) => {
    const { providerStatuses } = await import("./providers/status.server");
    const { productionPlanSchema, variationsSchema } = await import("./production-schema");

    const { data: row, error } = await context.supabase
      .from("campaigns")
      .select("brief, creative_bible, production_plan, variations, selected_variation_id")
      .eq("id", data.id)
      .eq("user_id", context.userId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!row) throw new Error("Campaign not found");

    const { data: assets } = await context.supabase
      .from("campaign_assets")
      .select("kind, status, is_selected")
      .eq("campaign_id", data.id)
      .eq("user_id", context.userId);

    const list = assets ?? [];
    const readyImages = list.filter((a) => a.kind === "image" && a.status === "ready").length;
    const readyVideos = list.filter((a) => a.kind === "video" && a.status === "ready").length;
    const readyAudio = list.filter((a) => a.kind === "audio" && a.status === "ready").length;

    const plan = productionPlanSchema.safeParse(row.production_plan);
    const variations = variationsSchema.safeParse(row.variations);
    const providers = providerStatuses();
    const provider = (id: string) => providers.find((p) => p.id === id) ?? null;

    const step = (args: {
      id: string;
      label: string;
      description: string;
      done: boolean;
      detail: string;
      providerId?: string;
      implemented?: boolean;
      route?: "director" | "lab" | "studio" | "workspace";
    }) => {
      const p = args.providerId ? provider(args.providerId) : null;
      return {
        id: args.id,
        label: args.label,
        description: args.description,
        done: args.done,
        detail: args.detail,
        route: args.route ?? null,
        implemented: args.implemented ?? true,
        provider: p
          ? {
              id: p.id,
              label: p.label,
              configured: p.configured,
              requiredSecrets: p.requiredSecrets,
            }
          : null,
      };
    };

    return {
      steps: [
        step({
          id: "concept",
          label: "Concept",
          description: "Approved campaign brief and concept.",
          done: Boolean(row.brief),
          detail: row.brief ? "Campaign brief is stored." : "No brief yet — run Smart Onboarding.",
          route: "workspace",
        }),
        step({
          id: "direction",
          label: "Creative direction",
          description: "Creative bible: visual and verbal rules.",
          done: Boolean(row.creative_bible),
          detail: row.creative_bible ? "Creative bible is stored." : "No creative bible yet.",
          route: "workspace",
        }),
        step({
          id: "storyboard",
          label: "Storyboard",
          description: "Shot-by-shot storyboard from the AI Director.",
          done: plan.success && plan.data.storyboard.length > 0,
          detail:
            plan.success && plan.data.storyboard.length > 0
              ? `${plan.data.storyboard.length} frames · ${plan.data.durationSeconds}s · ${plan.data.aspectRatio}`
              : "No production plan yet.",
          route: "director",
        }),
        step({
          id: "shotlist",
          label: "Shot list",
          description: "Executable shot list with camera and movement.",
          done: plan.success && plan.data.shotList.length > 0,
          detail:
            plan.success && plan.data.shotList.length > 0
              ? `${plan.data.shotList.length} shots planned.`
              : "No shot list yet.",
          route: "director",
        }),
        step({
          id: "variations",
          label: "Creative variations",
          description: "Explored creative levers in the Creative Lab.",
          done: variations.success && variations.data.items.length > 0,
          detail:
            variations.success && variations.data.items.length > 0
              ? `${variations.data.items.length} variation(s)${row.selected_variation_id ? " · one selected" : ""}`
              : "No variations generated yet.",
          route: "lab",
        }),
        step({
          id: "images",
          label: "Reference & image assets",
          description: "Real generated images stored privately.",
          done: readyImages > 0,
          detail:
            readyImages > 0 ? `${readyImages} image asset(s) ready.` : "No images generated yet.",
          providerId: "image",
          route: "studio",
        }),
        step({
          id: "video",
          label: "Video generation",
          description: "Turning the storyboard into real video footage.",
          done: readyVideos > 0,
          detail:
            readyVideos > 0
              ? `${readyVideos} video asset(s) ready.`
              : "No video integration is implemented in this build, so no video can be produced here.",
          providerId: "veo",
          implemented: false,
          route: "studio",
        }),
        step({
          id: "voiceover",
          label: "Voiceover",
          description: "Narration generated from the script.",
          done: readyAudio > 0,
          detail:
            readyAudio > 0
              ? `${readyAudio} audio asset(s) ready.`
              : "No voiceover integration is implemented in this build.",
          providerId: "elevenlabs",
          implemented: false,
          route: "studio",
        }),
        step({
          id: "music",
          label: "Music & sound",
          description: "Music bed and sound design.",
          done: false,
          detail: "SnapBrief writes music direction but never claims to have produced audio.",
          providerId: "music",
          implemented: false,
          route: "director",
        }),
      ],
    };
  });

/* ---------------- Creative Lab ---------------- */

const leverEnum = z.enum(["hook", "visualDirection", "style", "cta", "audience", "message"]);

function newId(): string {
  return `v_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;
}

export const runVariations = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        id: z.string().uuid(),
        levers: z.array(leverEnum).max(6).default([]),
        count: variationCountSchema.default(4),
        instruction: z.string().max(1000).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { campaignContext } = await import("./ai/context.server");
    const { buildVariations } = await import("./ai/production.server");
    const { validateVariationSet, variationsSchema } = await import("./production-schema");
    const { aiErrorMessage } = await import("./ai/generator.server");

    const { ctx } = await campaignContext(context.supabase, data.id, context.userId);
    try {
      const { set, model } = await buildVariations(ctx, {
        levers: data.levers,
        count: data.count,
        ...(data.instruction ? { instruction: data.instruction } : {}),
      });
      const now = new Date().toISOString();
      const items = set.variations.slice(0, data.count).map((item) => ({
        ...item,
        id: newId(),
        recommendationNote: "",
        createdAt: now,
      }));
      const checked = validateVariationSet(items, data.count);
      if (!checked.ok) throw new Error(checked.error);
      const recommended = items.find((item) => item.label === set.recommended);
      const value = variationsSchema.parse({
        items,
        varied: data.levers,
        recommendedId: recommended?.id ?? "",
        recommendationWhy: set.why,
        model,
        updatedAt: now,
      });
      const { error } = await context.supabase
        .from("campaigns")
        .update({
          variations: value as unknown as Json,
          selected_variation_id: null,
          updated_at: now,
        })
        .eq("id", data.id)
        .eq("user_id", context.userId);
      if (error) throw new Error(error.message);
      return value;
    } catch (error) {
      throw new Error(aiErrorMessage(error));
    }
  });

export const reworkVariationFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        id: z.string().uuid(),
        variationId: z.string().min(2).max(60),
        mode: z.enum(["regenerate", "improve"]),
        instruction: z.string().max(1000).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { campaignContext } = await import("./ai/context.server");
    const { reworkVariation } = await import("./ai/production.server");
    const { validateVariationEdit, variationsSchema, variationSchema } =
      await import("./production-schema");
    const { aiErrorMessage } = await import("./ai/generator.server");

    const { campaign, ctx } = await campaignContext(context.supabase, data.id, context.userId);
    const parsed = variationsSchema.safeParse(campaign.variations);
    if (!parsed.success) throw new Error("Generate variations first.");
    const current = parsed.data.items.find((item) => item.id === data.variationId);
    if (!current) throw new Error("Variation not found");

    try {
      const next = await reworkVariation(ctx, {
        current: current as unknown as Record<string, unknown>,
        mode: data.mode,
        levers: parsed.data.varied as never,
        ...(data.instruction ? { instruction: data.instruction } : {}),
      });
      const merged = variationSchema.parse({
        ...current,
        ...next,
        id: current.id,
        createdAt: current.createdAt,
      });
      const checked = validateVariationEdit(merged, parsed.data.items);
      if (!checked.ok) throw new Error(checked.error);
      const value = variationsSchema.parse({
        ...parsed.data,
        items: parsed.data.items.map((item) => (item.id === current.id ? merged : item)),
        updatedAt: new Date().toISOString(),
      });
      const { error } = await context.supabase
        .from("campaigns")
        .update({ variations: value as unknown as Json })
        .eq("id", data.id)
        .eq("user_id", context.userId);
      if (error) throw new Error(error.message);
      return value;
    } catch (error) {
      throw new Error(aiErrorMessage(error));
    }
  });

export const saveVariation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ id: z.string().uuid(), variation: z.unknown() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { validateVariationEdit, variationsSchema, variationSchema } =
      await import("./production-schema");
    const incoming = variationSchema.parse(data.variation);
    const { data: row, error: loadError } = await context.supabase
      .from("campaigns")
      .select("variations")
      .eq("id", data.id)
      .eq("user_id", context.userId)
      .maybeSingle();
    if (loadError) throw new Error(loadError.message);
    const parsed = variationsSchema.safeParse(row?.variations);
    if (!parsed.success) throw new Error("Generate variations first.");
    const checked = validateVariationEdit(incoming, parsed.data.items);
    if (!checked.ok) throw new Error(checked.error);

    const now = new Date().toISOString();
    const value = variationsSchema.parse({
      ...parsed.data,
      items: parsed.data.items.map((item) => (item.id === incoming.id ? incoming : item)),
      updatedAt: now,
    });
    const { error } = await context.supabase
      .from("campaigns")
      .update({ variations: value as unknown as Json, updated_at: now })
      .eq("id", data.id)
      .eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    return value;
  });

/** Selects a variation for the campaign and pushes its message into the bible. */
export const selectVariation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ id: z.string().uuid(), variationId: z.string().max(60) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { variationsSchema } = await import("./production-schema");
    const { creativeBibleSchema } = await import("./intelligence-schema");
    const { data: row, error: loadError } = await context.supabase
      .from("campaigns")
      .select("variations, creative_bible")
      .eq("id", data.id)
      .eq("user_id", context.userId)
      .maybeSingle();
    if (loadError) throw new Error(loadError.message);
    const parsed = variationsSchema.safeParse(row?.variations);
    if (!parsed.success) throw new Error("Generate variations first.");

    const chosen = data.variationId
      ? parsed.data.items.find((item) => item.id === data.variationId)
      : null;
    if (data.variationId && !chosen) throw new Error("Variation not found");

    let bible: Json | undefined;
    if (chosen) {
      const existing = creativeBibleSchema.safeParse(row?.creative_bible ?? {});
      const base = existing.success ? existing.data : creativeBibleSchema.parse({});
      bible = creativeBibleSchema.parse({
        ...base,
        coreMessage: chosen.message || base.coreMessage,
        cta: chosen.cta || base.cta,
        visualStyle: chosen.visualDirection || base.visualStyle,
      }) as unknown as Json;
    }

    const { error } = await context.supabase
      .from("campaigns")
      .update({
        selected_variation_id: data.variationId || null,
        ...(bible ? { creative_bible: bible } : {}),
      })
      .eq("id", data.id)
      .eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    return { selectedVariationId: data.variationId || null };
  });

/** Creates a real image asset from a variation's image prompt (never a placeholder). */
export const createAssetFromVariation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        id: z.string().uuid(),
        variationId: z.string().max(60),
        aspectRatio: z.string().max(10).default("1:1"),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { imageProviderConfigured } = await import("./providers/image.server");
    const { variationsSchema } = await import("./production-schema");
    if (!imageProviderConfigured()) {
      throw new Error(
        "NOT CONFIGURED: image generation is unavailable. Add LOVABLE_API_KEY in Project Settings → Secrets.",
      );
    }
    const { data: row, error: loadError } = await context.supabase
      .from("campaigns")
      .select("variations")
      .eq("id", data.id)
      .eq("user_id", context.userId)
      .maybeSingle();
    if (loadError) throw new Error(loadError.message);
    const parsed = variationsSchema.safeParse(row?.variations);
    if (!parsed.success) throw new Error("Generate variations first.");
    const variation = parsed.data.items.find((item) => item.id === data.variationId);
    if (!variation) throw new Error("Variation not found");

    const { data: asset, error } = await context.supabase
      .from("campaign_assets")
      .insert({
        campaign_id: data.id,
        user_id: context.userId,
        kind: "image",
        purpose: "creative-lab",
        name: `${variation.label || "Variation"} — key visual`,
        status: "pending",
        prompt:
          variation.imagePrompt ||
          [variation.visualDirection, variation.style, variation.message]
            .filter(Boolean)
            .join(". "),
        aspect_ratio: data.aspectRatio,
        metadata: { source: "creative-lab", variationId: variation.id } as NonNullable<Json>,
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    return { assetId: asset.id };
  });

/* ---------------- Hook Lab ---------------- */

export const runHookLab = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        id: z.string().uuid(),
        channel: z.string().min(2).max(80).default("short-form video"),
        count: z.number().int().min(3).max(10).default(6),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { campaignContext } = await import("./ai/context.server");
    const { generateHooks } = await import("./ai/director.server");
    const { hooksSchema } = await import("./production-schema");
    const { aiErrorMessage } = await import("./ai/generator.server");

    const { ctx } = await campaignContext(context.supabase, data.id, context.userId);
    try {
      const hooks = await generateHooks(ctx, { channel: data.channel, count: data.count });
      const value = hooksSchema.parse({
        channel: data.channel,
        items: hooks.map((hook, index) => ({
          id: `h_${Date.now().toString(36)}_${index}`,
          ...hook,
        })),
        updatedAt: new Date().toISOString(),
      });
      const { error } = await context.supabase
        .from("campaigns")
        .update({ hooks: value as unknown as Json })
        .eq("id", data.id)
        .eq("user_id", context.userId);
      if (error) throw new Error(error.message);
      return value;
    } catch (error) {
      throw new Error(aiErrorMessage(error));
    }
  });

/** Applies a stored hook to a variation or to the production plan. */
export const applyHook = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        id: z.string().uuid(),
        hook: z.string().min(2).max(400),
        target: z.enum(["variation", "plan"]),
        variationId: z.string().max(60).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { variationsSchema, productionPlanSchema } = await import("./production-schema");
    const { data: row, error: loadError } = await context.supabase
      .from("campaigns")
      .select("variations, production_plan")
      .eq("id", data.id)
      .eq("user_id", context.userId)
      .maybeSingle();
    if (loadError) throw new Error(loadError.message);

    if (data.target === "plan") {
      const parsed = productionPlanSchema.safeParse(row?.production_plan);
      if (!parsed.success) throw new Error("Generate the production plan first.");
      const plan = { ...parsed.data, hook: data.hook, updatedAt: new Date().toISOString() };
      const { error } = await context.supabase
        .from("campaigns")
        .update({ production_plan: plan as unknown as Json })
        .eq("id", data.id)
        .eq("user_id", context.userId);
      if (error) throw new Error(error.message);
      return { target: "plan" as const };
    }

    const parsed = variationsSchema.safeParse(row?.variations);
    if (!parsed.success) throw new Error("Generate variations first.");
    if (!data.variationId) throw new Error("Pick a variation to apply the hook to.");
    if (!parsed.data.items.some((item) => item.id === data.variationId)) {
      throw new Error("Variation not found");
    }
    const value = variationsSchema.parse({
      ...parsed.data,
      items: parsed.data.items.map((item) =>
        item.id === data.variationId ? { ...item, hook: data.hook } : item,
      ),
      updatedAt: new Date().toISOString(),
    });
    const { error } = await context.supabase
      .from("campaigns")
      .update({ variations: value as unknown as Json })
      .eq("id", data.id)
      .eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    return { target: "variation" as const };
  });

/** "Make it better" for a single free-text plan field. */
export const improvePlanField = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        id: z.string().uuid(),
        field: z.enum([
          "concept",
          "hook",
          "script",
          "cameraDirection",
          "lighting",
          "pacing",
          "transitions",
          "productPlacement",
          "onScreenText",
          "voiceoverDirection",
          "musicDirection",
          "soundDesign",
          "finalCta",
        ]),
        instruction: z.string().min(2).max(600),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { campaignContext } = await import("./ai/context.server");
    const { improveText } = await import("./ai/production.server");
    const { productionPlanSchema } = await import("./production-schema");
    const { aiErrorMessage } = await import("./ai/generator.server");

    const { campaign, ctx } = await campaignContext(context.supabase, data.id, context.userId);
    const parsed = productionPlanSchema.safeParse(campaign.production_plan);
    if (!parsed.success) throw new Error("Generate the production plan first.");

    try {
      const text = await improveText(ctx, {
        label: data.field,
        current: String(parsed.data[data.field] ?? ""),
        instruction: data.instruction,
      });
      const plan = { ...parsed.data, [data.field]: text, updatedAt: new Date().toISOString() };
      const { error } = await context.supabase
        .from("campaigns")
        .update({ production_plan: plan as unknown as Json })
        .eq("id", data.id)
        .eq("user_id", context.userId);
      if (error) throw new Error(error.message);
      return plan;
    } catch (error) {
      throw new Error(aiErrorMessage(error));
    }
  });
