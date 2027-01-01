import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Json } from "@/integrations/supabase/types";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

/**
 * MarketingDirector server functions: the persistence layer for every
 * orchestration stage (intelligence -> questions -> persona -> brief ->
 * angles -> approval -> natural-language edits -> review -> next steps).
 */

export const runProductIntelligence = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { campaignContext, loadProductImages } = await import("./ai/context.server");
    const { analyseProduct } = await import("./ai/director.server");
    const { aiErrorMessage } = await import("./ai/generator.server");

    const { ctx } = await campaignContext(context.supabase, data.id, context.userId);
    try {
      const images = await loadProductImages(context.supabase, data.id, context.userId);
      const { value, model } = await analyseProduct(ctx, images);
      const { error } = await context.supabase
        .from("campaigns")
        .update({ intelligence: value as unknown as Json })
        .eq("id", data.id)
        .eq("user_id", context.userId);
      if (error) throw new Error(error.message);
      return { intelligence: value, model, imagesAnalysed: images.length };
    } catch (error) {
      throw new Error(aiErrorMessage(error));
    }
  });

export const saveProductIntelligence = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ id: z.string().uuid(), intelligence: z.unknown() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { productIntelligenceSchema } = await import("./intelligence-schema");
    const parsed = productIntelligenceSchema.parse(data.intelligence);
    const { error } = await context.supabase
      .from("campaigns")
      .update({ intelligence: parsed as unknown as Json })
      .eq("id", data.id)
      .eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    return { intelligence: parsed };
  });

export const runClarifyingQuestions = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { campaignContext } = await import("./ai/context.server");
    const { clarifyingQuestions } = await import("./ai/director.server");
    const { aiErrorMessage } = await import("./ai/generator.server");

    const { ctx } = await campaignContext(context.supabase, data.id, context.userId);
    try {
      const value = await clarifyingQuestions(ctx);
      const { error } = await context.supabase
        .from("campaigns")
        .update({ clarifications: value as unknown as Json })
        .eq("id", data.id)
        .eq("user_id", context.userId);
      if (error) throw new Error(error.message);
      return value;
    } catch (error) {
      throw new Error(aiErrorMessage(error));
    }
  });

export const saveClarifyingAnswers = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        id: z.string().uuid(),
        answers: z.record(z.string().max(80), z.string().max(2000)),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("campaigns")
      .update({ answers: data.answers as unknown as NonNullable<Json> })
      .eq("id", data.id)
      .eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const runPersona = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { campaignContext } = await import("./ai/context.server");
    const { buildPersona } = await import("./ai/director.server");
    const { aiErrorMessage } = await import("./ai/generator.server");

    const { ctx } = await campaignContext(context.supabase, data.id, context.userId);
    try {
      const value = await buildPersona(ctx);
      const { error } = await context.supabase
        .from("campaigns")
        .update({
          persona: value as unknown as Json,
          // Keep the AI original as the restore baseline for the persona editor.
          persona_ai: value as unknown as Json,
          persona_edited_at: null,
        })
        .eq("id", data.id)
        .eq("user_id", context.userId);
      if (error) throw new Error(error.message);
      return value;
    } catch (error) {
      throw new Error(aiErrorMessage(error));
    }
  });

export const runCampaignBrief = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { campaignContext } = await import("./ai/context.server");
    const { buildBrief } = await import("./ai/director.server");
    const { aiErrorMessage } = await import("./ai/generator.server");

    const { ctx } = await campaignContext(context.supabase, data.id, context.userId);
    try {
      const value = await buildBrief(ctx);
      const { creativeBible, assetPlan, ...brief } = value;
      const { error } = await context.supabase
        .from("campaigns")
        .update({
          brief: brief as unknown as Json,
          creative_bible: creativeBible as unknown as Json,
          asset_plan: assetPlan as unknown as Json,
        })
        .eq("id", data.id)
        .eq("user_id", context.userId);
      if (error) throw new Error(error.message);
      return value;
    } catch (error) {
      throw new Error(aiErrorMessage(error));
    }
  });

export const saveCampaignBrief = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ id: z.string().uuid(), brief: z.unknown() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { campaignBriefDocSchema } = await import("./intelligence-schema");
    const parsed = campaignBriefDocSchema.parse(data.brief);
    const { creativeBible, assetPlan, ...brief } = parsed;
    const { error } = await context.supabase
      .from("campaigns")
      .update({
        brief: brief as unknown as Json,
        creative_bible: creativeBible as unknown as Json,
        asset_plan: assetPlan as unknown as Json,
      })
      .eq("id", data.id)
      .eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const approveCampaignBrief = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("campaigns")
      .update({ brief_approved_at: new Date().toISOString(), status: "approved" })
      .eq("id", data.id)
      .eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const runAngles = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { campaignContext } = await import("./ai/context.server");
    const { findAngles } = await import("./ai/director.server");
    const { aiErrorMessage } = await import("./ai/generator.server");

    const { ctx } = await campaignContext(context.supabase, data.id, context.userId);
    try {
      const value = await findAngles(ctx);
      const { error } = await context.supabase
        .from("campaigns")
        .update({ angles: value as unknown as Json })
        .eq("id", data.id)
        .eq("user_id", context.userId);
      if (error) throw new Error(error.message);
      return value;
    } catch (error) {
      throw new Error(aiErrorMessage(error));
    }
  });

export const selectAngle = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ id: z.string().uuid(), angle: z.string().min(1).max(300) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { loadCampaign } = await import("./ai/context.server");
    const campaign = await loadCampaign(context.supabase, data.id, context.userId);
    const brief = (campaign.brief ?? null) as Record<string, unknown> | null;

    const { error } = await context.supabase
      .from("campaigns")
      .update({
        selected_angle: data.angle,
        ...(brief ? { brief: { ...brief, angle: data.angle } as unknown as Json } : {}),
      })
      .eq("id", data.id)
      .eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const listCampaignMessages = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase
      .from("campaign_messages")
      .select("id, role, content, actions, created_at")
      .eq("campaign_id", data.id)
      .eq("user_id", context.userId)
      .order("created_at", { ascending: true })
      .limit(200);
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

/** Ask SnapBrief: interpret a plain-language request and apply it. */
export const askSnapBrief = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ id: z.string().uuid(), instruction: z.string().min(2).max(2000) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { campaignContext, toContext, loadBrandKit, loadBusinessTwinContext, campaignBrandName } =
      await import("./ai/context.server");
    const { interpretEdit, improveSection } = await import("./ai/director.server");
    const { aiErrorMessage } = await import("./ai/generator.server");
    const { SECTION_TYPES } = await import("./campaign-schema");
    const { creativeBibleSchema } = await import("./intelligence-schema");

    // Verify the caller owns this campaign BEFORE any write, so a foreign
    // campaign id can never receive a message row.
    const { campaign, ctx } = await campaignContext(supabase, data.id, userId);

    await supabase
      .from("campaign_messages")
      .insert({ campaign_id: data.id, user_id: userId, role: "user", content: data.instruction });

    const { data: assetRows } = await supabase
      .from("campaign_assets")
      .select("purpose, kind")
      .eq("campaign_id", data.id)
      .eq("user_id", userId);

    try {
      const edit = await interpretEdit(ctx, {
        instruction: data.instruction,
        availableSections: SECTION_TYPES,
        assets: (assetRows ?? []).map((a) => ({ purpose: a.purpose, kind: a.kind })),
      });

      // Persist creative-bible / brief updates so later generation inherits them.
      const currentBible = (campaign.creative_bible ?? {}) as Record<string, unknown>;
      const nextBible = creativeBibleSchema.parse({
        ...currentBible,
        ...edit.creativeBibleUpdates,
      });
      const currentBrief = (campaign.brief ?? {}) as Record<string, unknown>;
      const nextBrief = { ...currentBrief, ...edit.briefUpdates };

      await supabase
        .from("campaigns")
        .update({
          creative_bible: nextBible as unknown as Json,
          brief: nextBrief as unknown as Json,
        })
        .eq("id", data.id)
        .eq("user_id", userId);

      // Regenerate the sections the director identified, in place.
      const { data: sections } = await supabase
        .from("campaign_sections")
        .select("section_type, content")
        .eq("campaign_id", data.id)
        .eq("user_id", userId);

      const existing = new Map((sections ?? []).map((s) => [s.section_type, s.content]));
      const campaignBrand = campaignBrandName(campaign);
      const [brandKit, businessTwinContext] = await Promise.all([
        loadBrandKit(supabase, userId, campaignBrand),
        loadBusinessTwinContext(supabase, userId, campaignBrand),
      ]);
      const updatedCtx = toContext(
        {
          ...campaign,
          creative_bible: nextBible as unknown as Json,
          brief: nextBrief as unknown as Json,
        },
        brandKit,
        businessTwinContext,
      );

      const updated: string[] = [];
      const skipped: string[] = [];
      for (const raw of edit.sectionsToRegenerate.slice(0, 6)) {
        const sectionType = SECTION_TYPES.find((t) => t === raw);
        if (!sectionType) continue;
        if (!existing.has(sectionType)) {
          skipped.push(sectionType);
          continue;
        }
        const improved = await improveSection(updatedCtx, {
          sectionType,
          current: existing.get(sectionType),
          instruction: data.instruction,
        });
        const { error } = await supabase.from("campaign_sections").upsert(
          {
            campaign_id: data.id,
            user_id: userId,
            section_type: sectionType,
            content: improved as NonNullable<Json>,
            is_demo: false,
          },
          { onConflict: "campaign_id,section_type" },
        );
        if (!error) updated.push(sectionType);
      }

      // Requested new media is queued as pending assets — never faked.
      const queued: string[] = [];
      if (edit.newAssets.length) {
        const rows = edit.newAssets.slice(0, 6).map((item) => ({
          campaign_id: data.id,
          user_id: userId,
          kind: item.kind,
          purpose: item.purpose,
          name: item.title,
          status: "pending",
          prompt: item.prompt,
          aspect_ratio: item.aspectRatio,
          metadata: { source: "ask-snapbrief" } as NonNullable<Json>,
        }));
        const { error } = await supabase.from("campaign_assets").insert(rows);
        if (!error) queued.push(...rows.map((r) => r.name));
      }

      const summary = [
        edit.explanation,
        updated.length ? `Updated: ${updated.join(", ")}.` : "",
        skipped.length ? `Not generated yet, so left untouched: ${skipped.join(", ")}.` : "",
        queued.length ? `Queued new assets: ${queued.join(", ")}.` : "",
      ]
        .filter(Boolean)
        .join(" ");

      await supabase.from("campaign_messages").insert({
        campaign_id: data.id,
        user_id: userId,
        role: "assistant",
        content: summary,
        actions: {
          updatedSections: updated,
          queuedAssets: queued,
          intent: edit.intent,
        } as NonNullable<Json>,
      });

      return { summary, updatedSections: updated, queuedAssets: queued };
    } catch (error) {
      const message = aiErrorMessage(error);
      await supabase.from("campaign_messages").insert({
        campaign_id: data.id,
        user_id: userId,
        role: "assistant",
        content: `I couldn't apply that change: ${message}`,
        actions: { failed: true } as NonNullable<Json>,
      });
      throw new Error(message);
    }
  });

export const runCampaignReview = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { campaignContext } = await import("./ai/context.server");
    const { reviewCampaign } = await import("./ai/director.server");
    const { aiErrorMessage } = await import("./ai/generator.server");

    const { ctx } = await campaignContext(context.supabase, data.id, context.userId);
    const [{ data: sections }, { data: assets }] = await Promise.all([
      context.supabase
        .from("campaign_sections")
        .select("section_type, content")
        .eq("campaign_id", data.id)
        .eq("user_id", context.userId),
      context.supabase
        .from("campaign_assets")
        .select("kind, name, status")
        .eq("campaign_id", data.id)
        .eq("user_id", context.userId),
    ]);

    try {
      const value = await reviewCampaign(ctx, {
        sections: (sections ?? []).map((s) => ({ type: s.section_type, content: s.content })),
        assets: (assets ?? []).map((a) => ({ kind: a.kind, name: a.name, status: a.status })),
      });
      const { error } = await context.supabase
        .from("campaigns")
        .update({ review: value as unknown as Json })
        .eq("id", data.id)
        .eq("user_id", context.userId);
      if (error) throw new Error(error.message);
      return value;
    } catch (error) {
      throw new Error(aiErrorMessage(error));
    }
  });

/** "What should I do next?" — derived from real campaign state, no AI guessing. */
export const getNextSteps = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { loadCampaign } = await import("./ai/context.server");
    const { SECTION_TYPES, SECTION_LABELS } = await import("./campaign-schema");

    const campaign = await loadCampaign(context.supabase, data.id, context.userId);
    const [{ data: sections }, { data: assets }] = await Promise.all([
      context.supabase
        .from("campaign_sections")
        .select("section_type, is_demo")
        .eq("campaign_id", data.id)
        .eq("user_id", context.userId),
      context.supabase
        .from("campaign_assets")
        .select("id, kind, status")
        .eq("campaign_id", data.id)
        .eq("user_id", context.userId),
    ]);

    type Step = {
      id: string;
      title: string;
      detail: string;
      priority: "high" | "medium" | "low";
      action: "onboarding" | "generate" | "section" | "studio" | "review" | "ask";
      target: string;
    };

    const steps: Step[] = [];
    const done = new Set((sections ?? []).map((s) => s.section_type));

    if (!campaign.intelligence) {
      steps.push({
        id: "intelligence",
        title: "Let SnapBrief understand your product",
        detail: "Run product intelligence so every later step works from real product truth.",
        priority: "high",
        action: "onboarding",
        target: "intelligence",
      });
    }
    if (!campaign.persona) {
      steps.push({
        id: "persona",
        title: "Generate your customer persona",
        detail: "The persona sharpens every headline, hook and email you generate.",
        priority: "high",
        action: "onboarding",
        target: "persona",
      });
    }
    if (!campaign.brief) {
      steps.push({
        id: "brief",
        title: "Create and approve the campaign brief",
        detail: "The brief locks the concept, positioning, core message and CTA before production.",
        priority: "high",
        action: "onboarding",
        target: "brief",
      });
    } else if (!campaign.brief_approved_at) {
      steps.push({
        id: "approve",
        title: "Approve your campaign brief",
        detail: "Approving the brief starts the campaign workflow.",
        priority: "high",
        action: "onboarding",
        target: "brief",
      });
    }
    if (!campaign.selected_angle) {
      steps.push({
        id: "angle",
        title: "Pick your strongest marketing angle",
        detail: "Compare strategic directions and lock the one with the best conversion odds.",
        priority: "medium",
        action: "onboarding",
        target: "angles",
      });
    }

    const missing = SECTION_TYPES.filter((t) => !done.has(t));
    if (missing.length === SECTION_TYPES.length) {
      steps.push({
        id: "generate",
        title: "Generate your campaign content",
        detail: "Strategy, ads, social, email, video script and landing copy in one pass.",
        priority: "high",
        action: "generate",
        target: "all",
      });
    } else if (missing.length) {
      steps.push({
        id: `sections-${missing[0]}`,
        title: `Generate the ${SECTION_LABELS[missing[0]!]} section`,
        detail: `Still missing: ${missing.map((m) => SECTION_LABELS[m]).join(", ")}.`,
        priority: "medium",
        action: "section",
        target: missing[0]!,
      });
    }

    const imageAssets = (assets ?? []).filter((a) => a.kind === "image");
    if (done.size > 0 && imageAssets.filter((a) => a.status === "ready").length === 0) {
      steps.push({
        id: "images",
        title: "Create your campaign images",
        detail: "Generate real hero, lifestyle and social imagery in Creative Studio.",
        priority: "medium",
        action: "studio",
        target: "images",
      });
    }
    const pending = (assets ?? []).filter((a) => a.status === "pending");
    if (pending.length) {
      steps.push({
        id: "pending-assets",
        title: `${pending.length} planned asset${pending.length > 1 ? "s" : ""} waiting`,
        detail: "Open Creative Studio to generate the assets SnapBrief planned for you.",
        priority: "medium",
        action: "studio",
        target: "pending",
      });
    }
    if (done.size > 0 && !campaign.review) {
      steps.push({
        id: "review",
        title: "Run a campaign review",
        detail: "Get an honest score plus the specific weaknesses worth fixing.",
        priority: "medium",
        action: "review",
        target: "review",
      });
    }
    if ((sections ?? []).some((s) => s.is_demo)) {
      steps.push({
        id: "demo",
        title: "Replace demo content",
        detail:
          "Some sections are clearly labelled demo data. Regenerate them with the AI provider.",
        priority: "high",
        action: "generate",
        target: "all",
      });
    }
    if (!steps.length) {
      steps.push({
        id: "polish",
        title: "Polish with Ask SnapBrief",
        detail:
          'Try "make it more premium" or "write stronger hooks" to refine the whole campaign.',
        priority: "low",
        action: "ask",
        target: "ask",
      });
    }

    return { steps, missingSections: missing };
  });

/** Provider configuration status — names of required secrets only, never values. */
export const getProviderStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    const { providerStatuses } = await import("./providers/status.server");
    return providerStatuses();
  });

/** Manual edits to the Creative Bible — the consistency contract for generation. */
export const saveCreativeBible = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ id: z.string().uuid(), creativeBible: z.unknown() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { creativeBibleSchema } = await import("./intelligence-schema");
    const parsed = creativeBibleSchema.parse(data.creativeBible);
    const { error } = await context.supabase
      .from("campaigns")
      .update({ creative_bible: parsed as unknown as Json })
      .eq("id", data.id)
      .eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    return { creativeBible: parsed };
  });

/** Smart onboarding step 1: minimal product truth (name, description, URL). */
export const saveProductBasics = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        id: z.string().uuid(),
        name: z.string().min(2).max(160),
        description: z.string().min(10).max(4000),
        productUrl: z.string().max(500).default(""),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: row, error: loadError } = await context.supabase
      .from("campaigns")
      .select("product")
      .eq("id", data.id)
      .eq("user_id", context.userId)
      .maybeSingle();
    if (loadError) throw new Error(loadError.message);
    if (!row) throw new Error("Campaign not found");

    const product = { ...((row.product ?? {}) as Record<string, unknown>) };
    product["name"] = data.name;
    product["description"] = data.description;

    const { error } = await context.supabase
      .from("campaigns")
      .update({
        name: data.name,
        product: product as unknown as NonNullable<Json>,
        product_url: data.productUrl || null,
      })
      .eq("id", data.id)
      .eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
