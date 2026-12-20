import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Json } from "@/integrations/supabase/types";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { isOwnedStoragePath } from "./campaign-ownership";
import {
  campaignBriefSchema,
  SECTION_TYPES,
  sectionSchemas,
  adsSchema,
  socialSchema,
  type CampaignBrief,
  type AdVariation,
  type SocialPost,
} from "./campaign-schema";
import {
  formatPartialGenerationError,
  getMissingSections,
  summarizeCampaignAssets,
} from "./channels/registry";

/**
 * All campaign reads/writes go through these authenticated server functions.
 * Every query is scoped to the signed-in user (RLS enforces it a second time).
 */

const idSchema = z.object({ id: z.string().uuid() });
const sectionTypeSchema = z.enum(SECTION_TYPES);

async function syncCampaignTimestampAndDemo(
  supabase: import("@supabase/supabase-js").SupabaseClient<
    import("@/integrations/supabase/types").Database
  >,
  campaignId: string,
  userId: string,
) {
  const { data: sectionFlags } = await supabase
    .from("campaign_sections")
    .select("is_demo")
    .eq("campaign_id", campaignId)
    .eq("user_id", userId);
  const patch: { updated_at: string; is_demo?: boolean } = {
    updated_at: new Date().toISOString(),
  };
  if (sectionFlags && sectionFlags.length > 0) {
    patch.is_demo = sectionFlags.some((row) => row.is_demo);
  }
  await supabase.from("campaigns").update(patch).eq("id", campaignId).eq("user_id", userId);
}

export const listCampaigns = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({ search: z.string().max(160).optional(), status: z.string().optional() })
      .parse(input ?? {}),
  )
  .handler(async ({ data, context }) => {
    let query = context.supabase
      .from("campaigns")
      .select("id, name, status, product, is_demo, created_at, updated_at, generated_at")
      .eq("user_id", context.userId)
      .order("updated_at", { ascending: false })
      .limit(200);

    if (data.search) query = query.ilike("name", `%${data.search}%`);
    if (data.status && data.status !== "all") query = query.eq("status", data.status);

    const { data: rows, error } = await query;
    if (error) throw new Error(error.message);
    const campaigns = rows ?? [];
    if (campaigns.length === 0) return [];

    const { data: sectionRows, error: sectionsError } = await context.supabase
      .from("campaign_sections")
      .select("campaign_id, section_type, content")
      .eq("user_id", context.userId)
      .in(
        "campaign_id",
        campaigns.map((c) => c.id),
      );
    if (sectionsError) throw new Error(sectionsError.message);

    const byCampaign = new Map<string, Array<{ section_type: string; content: unknown }>>();
    for (const row of sectionRows ?? []) {
      const list = byCampaign.get(row.campaign_id) ?? [];
      list.push(row);
      byCampaign.set(row.campaign_id, list);
    }

    return campaigns.map((campaign) => {
      const summary = summarizeCampaignAssets(byCampaign.get(campaign.id) ?? []);
      return {
        ...campaign,
        section_count: summary.generatedChannels,
        total_sections: summary.totalChannels,
        asset_count: summary.totalAssets,
      };
    });
  });

export const getCampaign = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => idSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { data: campaign, error } = await context.supabase
      .from("campaigns")
      .select("*")
      .eq("id", data.id)
      .eq("user_id", context.userId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!campaign) throw new Error("Campaign not found");

    const [{ data: sections, error: sectionsError }, { data: images, error: imagesError }] =
      await Promise.all([
        context.supabase
          .from("campaign_sections")
          .select("id, campaign_id, section_type, content, is_demo, updated_at")
          .eq("campaign_id", data.id)
          .eq("user_id", context.userId),
        context.supabase
          .from("campaign_images")
          .select("id, storage_path, file_name, content_type, size_bytes")
          .eq("campaign_id", data.id)
          .eq("user_id", context.userId)
          .order("created_at", { ascending: true }),
      ]);

    if (sectionsError) throw new Error(sectionsError.message);
    if (imagesError) throw new Error(imagesError.message);
    return { campaign, sections: sections ?? [], images: images ?? [] };
  });

export const createCampaign = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ brief: campaignBriefSchema }).parse(input))
  .handler(async ({ data, context }) => {
    const { brief } = data;
    const { data: row, error } = await context.supabase
      .from("campaigns")
      .insert({
        user_id: context.userId,
        name: brief.name || brief.product.name,
        status: "draft",
        product: brief.product,
        objective: brief.objective,
        audience: brief.audience,
        style: brief.style,
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    return { id: row.id };
  });

export const updateCampaignBrief = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ id: z.string().uuid(), brief: campaignBriefSchema }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("campaigns")
      .update({
        name: data.brief.name,
        product: data.brief.product,
        objective: data.brief.objective,
        audience: data.brief.audience,
        style: data.brief.style,
      })
      .eq("id", data.id)
      .eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const renameCampaign = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ id: z.string().uuid(), name: z.string().min(2).max(160) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("campaigns")
      .update({ name: data.name })
      .eq("id", data.id)
      .eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteCampaign = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => idSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("campaigns")
      .delete()
      .eq("id", data.id)
      .eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const duplicateCampaign = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => idSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: original, error } = await supabase
      .from("campaigns")
      .select("*")
      .eq("id", data.id)
      .eq("user_id", userId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!original) throw new Error("Campaign not found");

    const { data: copy, error: copyError } = await supabase
      .from("campaigns")
      .insert({
        user_id: userId,
        name: `${original.name} (copy)`,
        status: original.status,
        product: original.product,
        objective: original.objective,
        audience: original.audience,
        style: original.style,
        is_demo: original.is_demo,
        generated_at: original.generated_at,
      })
      .select("id")
      .single();
    if (copyError) throw new Error(copyError.message);

    const { data: sections } = await supabase
      .from("campaign_sections")
      .select("section_type, content, is_demo")
      .eq("campaign_id", data.id)
      .eq("user_id", userId);

    if (sections?.length) {
      const { error: sectionError } = await supabase.from("campaign_sections").insert(
        sections.map((s) => ({
          campaign_id: copy.id,
          user_id: userId,
          section_type: s.section_type,
          content: s.content,
          is_demo: s.is_demo,
        })),
      );
      if (sectionError) throw new Error(sectionError.message);
    }

    return { id: copy.id };
  });

export const attachCampaignImages = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        campaignId: z.string().uuid(),
        images: z
          .array(
            z.object({
              storage_path: z.string().min(1).max(512),
              file_name: z.string().min(1).max(255),
              content_type: z.string().max(120).nullable().optional(),
              size_bytes: z.number().int().nonnegative().nullable().optional(),
            }),
          )
          .max(10),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    if (!data.images.length) return { count: 0 };
    const { data: campaign, error: campaignError } = await context.supabase
      .from("campaigns")
      .select("id")
      .eq("id", data.campaignId)
      .eq("user_id", context.userId)
      .maybeSingle();
    if (campaignError) throw new Error(campaignError.message);
    if (!campaign) throw new Error("Campaign not found");
    // Storage paths are always namespaced by user id; reject anything else or traversal.
    const invalid = data.images.find((i) => !isOwnedStoragePath(i.storage_path, context.userId));
    if (invalid) throw new Error("Invalid storage path");

    for (const image of data.images) {
      const { data: blob, error } = await context.supabase.storage
        .from("product-images")
        .download(image.storage_path);
      if (error || !blob)
        throw new Error("An uploaded image is unavailable. Please upload it again.");
      if (blob.size > 8 * 1024 * 1024) throw new Error("An image exceeds the 8 MB limit.");
    }

    const { error } = await context.supabase.from("campaign_images").insert(
      data.images.map((image) => ({
        campaign_id: data.campaignId,
        user_id: context.userId,
        storage_path: image.storage_path,
        file_name: image.file_name,
        content_type: image.content_type ?? null,
        size_bytes: image.size_bytes ?? null,
      })),
    );
    if (error) throw new Error(error.message);
    return { count: data.images.length };
  });

export const updateCampaignSection = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        campaignId: z.string().uuid(),
        sectionType: sectionTypeSchema,
        content: z.unknown(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const parsed = sectionSchemas[data.sectionType].safeParse(data.content);
    if (!parsed.success) throw new Error("This section has invalid content and was not saved.");
    const { data: campaign, error: campaignError } = await context.supabase
      .from("campaigns")
      .select("id")
      .eq("id", data.campaignId)
      .eq("user_id", context.userId)
      .maybeSingle();
    if (campaignError) throw new Error(campaignError.message);
    if (!campaign) throw new Error("Campaign not found");

    const { error } = await context.supabase.from("campaign_sections").upsert(
      {
        campaign_id: data.campaignId,
        user_id: context.userId,
        section_type: data.sectionType,
        content: parsed.data as NonNullable<Json>,
      },
      { onConflict: "campaign_id,section_type" },
    );
    if (error) throw new Error(error.message);

    await context.supabase
      .from("campaigns")
      .update({ updated_at: new Date().toISOString() })
      .eq("id", data.campaignId)
      .eq("user_id", context.userId);
    return { ok: true };
  });

export const generateCampaignContent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => idSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { generateCampaign, aiErrorMessage } = await import("./ai/generator.server");
    const { generationContextFor } = await import("./ai/context.server");

    const { data: campaign, error } = await supabase
      .from("campaigns")
      .select("*")
      .eq("id", data.id)
      .eq("user_id", userId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!campaign) throw new Error("Campaign not found");

    // Usage model: credits are tracked per profile so plan limits can be enforced later.
    const { data: profile } = await supabase
      .from("profiles")
      .select("ai_credits_used, ai_credits_limit")
      .eq("id", userId)
      .maybeSingle();
    if (profile && profile.ai_credits_used >= profile.ai_credits_limit) {
      throw new Error("You have reached your generation limit for this plan.");
    }

    const brief: CampaignBrief = {
      name: campaign.name,
      product: campaign.product as CampaignBrief["product"],
      objective: campaign.objective as CampaignBrief["objective"],
      audience: campaign.audience as CampaignBrief["audience"],
      style: campaign.style as CampaignBrief["style"],
    };

    const { error: startError } = await supabase
      .from("campaigns")
      .update({ status: "generating" })
      .eq("id", data.id)
      .eq("user_id", userId);
    if (startError) throw new Error(startError.message);

    try {
      const result = await generateCampaign(
        brief,
        await generationContextFor(supabase, campaign, userId),
      );

      if (result.sections.length > 0) {
        const { error: upsertError } = await supabase.from("campaign_sections").upsert(
          result.sections.map((s) => ({
            campaign_id: data.id,
            user_id: userId,
            section_type: s.sectionType,
            content: s.content as NonNullable<Json>,
            is_demo: s.isDemo,
          })),
          { onConflict: "campaign_id,section_type" },
        );
        if (upsertError) throw new Error(upsertError.message);
      }

      if (result.failed.length > 0) {
        await supabase
          .from("campaigns")
          .update({
            status: "error",
            generated_at: campaign.generated_at ?? new Date().toISOString(),
          })
          .eq("id", data.id)
          .eq("user_id", userId);
        await syncCampaignTimestampAndDemo(supabase, data.id, userId);
        throw new Error(
          formatPartialGenerationError(result.sections.length, SECTION_TYPES.length, result.failed),
        );
      }

      const { error: readyError } = await supabase
        .from("campaigns")
        .update({ status: "ready", is_demo: result.isDemo, generated_at: new Date().toISOString() })
        .eq("id", data.id)
        .eq("user_id", userId);
      if (readyError) throw new Error(readyError.message);

      if (profile) {
        await supabase
          .from("profiles")
          .update({ ai_credits_used: profile.ai_credits_used + 1 })
          .eq("id", userId);
      }

      return { isDemo: result.isDemo, notice: result.notice };
    } catch (generationError) {
      await supabase
        .from("campaigns")
        .update({ status: "error" })
        .eq("id", data.id)
        .eq("user_id", userId);
      throw new Error(aiErrorMessage(generationError));
    }
  });

export const generateMissingCampaignSections = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => idSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { generateMissingSections, aiErrorMessage } = await import("./ai/generator.server");
    const { generationContextFor } = await import("./ai/context.server");

    const { data: campaign, error } = await supabase
      .from("campaigns")
      .select("*")
      .eq("id", data.id)
      .eq("user_id", userId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!campaign) throw new Error("Campaign not found");

    const { data: existingSections, error: existingError } = await supabase
      .from("campaign_sections")
      .select("section_type, content")
      .eq("campaign_id", data.id)
      .eq("user_id", userId);
    if (existingError) throw new Error(existingError.message);

    const existing = existingSections ?? [];
    const missingTypes = getMissingSections(existing.map((row) => row.section_type));
    if (missingTypes.length === 0) {
      if (campaign.status !== "ready") {
        await supabase
          .from("campaigns")
          .update({ status: "ready", updated_at: new Date().toISOString() })
          .eq("id", data.id)
          .eq("user_id", userId);
      }
      return {
        generated: [],
        isDemo: campaign.is_demo,
        notice: "All channels are already present.",
      };
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("ai_credits_used, ai_credits_limit")
      .eq("id", userId)
      .maybeSingle();
    if (profile && profile.ai_credits_used >= profile.ai_credits_limit) {
      throw new Error("You have reached your generation limit for this plan.");
    }

    const brief: CampaignBrief = {
      name: campaign.name,
      product: campaign.product as CampaignBrief["product"],
      objective: campaign.objective as CampaignBrief["objective"],
      audience: campaign.audience as CampaignBrief["audience"],
      style: campaign.style as CampaignBrief["style"],
    };
    const existingStrategy = existing.find((row) => row.section_type === "strategy")?.content;

    try {
      const result = await generateMissingSections(
        missingTypes,
        brief,
        existingStrategy,
        await generationContextFor(supabase, campaign, userId),
      );

      if (result.sections.length > 0) {
        const { error: insertError } = await supabase.from("campaign_sections").upsert(
          result.sections.map((s) => ({
            campaign_id: data.id,
            user_id: userId,
            section_type: s.sectionType,
            content: s.content as NonNullable<Json>,
            is_demo: s.isDemo,
          })),
          { onConflict: "campaign_id,section_type", ignoreDuplicates: true },
        );
        if (insertError) throw new Error(insertError.message);
      }

      if (result.failed.length > 0) {
        await supabase
          .from("campaigns")
          .update({
            status: "error",
            generated_at: campaign.generated_at ?? new Date().toISOString(),
          })
          .eq("id", data.id)
          .eq("user_id", userId);
        await syncCampaignTimestampAndDemo(supabase, data.id, userId);
        throw new Error(
          formatPartialGenerationError(result.sections.length, missingTypes.length, result.failed),
        );
      }

      const { error: readyError } = await supabase
        .from("campaigns")
        .update({
          status: "ready",
          generated_at: campaign.generated_at ?? new Date().toISOString(),
        })
        .eq("id", data.id)
        .eq("user_id", userId);
      if (readyError) throw new Error(readyError.message);

      await syncCampaignTimestampAndDemo(supabase, data.id, userId);

      if (profile) {
        await supabase
          .from("profiles")
          .update({ ai_credits_used: profile.ai_credits_used + 1 })
          .eq("id", userId);
      }

      return {
        generated: result.sections.map((s) => s.sectionType),
        isDemo: result.isDemo,
        notice: result.notice,
      };
    } catch (generationError) {
      if (existing.length === 0) {
        await supabase
          .from("campaigns")
          .update({ status: "error" })
          .eq("id", data.id)
          .eq("user_id", userId);
      }
      throw new Error(aiErrorMessage(generationError));
    }
  });

export const regenerateCampaignAsset = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        id: z.string().uuid(),
        sectionType: z.enum(["ads", "social"]),
        index: z.number().int().min(0).max(50),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { regenerateAsset, aiErrorMessage } = await import("./ai/generator.server");
    const { generationContextFor } = await import("./ai/context.server");

    const { data: campaign, error } = await supabase
      .from("campaigns")
      .select("*")
      .eq("id", data.id)
      .eq("user_id", userId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!campaign) throw new Error("Campaign not found");

    const [{ data: sectionRow, error: sectionError }, { data: strategyRow }] = await Promise.all([
      supabase
        .from("campaign_sections")
        .select("id, content, is_demo")
        .eq("campaign_id", data.id)
        .eq("user_id", userId)
        .eq("section_type", data.sectionType)
        .maybeSingle(),
      supabase
        .from("campaign_sections")
        .select("content")
        .eq("campaign_id", data.id)
        .eq("user_id", userId)
        .eq("section_type", "strategy")
        .maybeSingle(),
    ]);
    if (sectionError) throw new Error(sectionError.message);
    if (!sectionRow) throw new Error("Generate this channel before regenerating an asset.");

    const brief: CampaignBrief = {
      name: campaign.name,
      product: campaign.product as CampaignBrief["product"],
      objective: campaign.objective as CampaignBrief["objective"],
      audience: campaign.audience as CampaignBrief["audience"],
      style: campaign.style as CampaignBrief["style"],
    };

    let currentAsset: AdVariation | SocialPost;
    let siblingAssets: Array<AdVariation | SocialPost>;
    let nextContent: unknown;
    let targetLabel: string;

    if (data.sectionType === "ads") {
      const parsed = adsSchema.safeParse(sectionRow.content);
      if (!parsed.success) throw new Error("Saved ads data could not be read.");
      const item = parsed.data.variations[data.index];
      if (!item) throw new Error("That ad variation no longer exists.");
      currentAsset = item;
      siblingAssets = parsed.data.variations.filter((_, i) => i !== data.index);
      targetLabel = `Ad variation ${data.index + 1}`;
      try {
        const result = await regenerateAsset({
          sectionType: "ads",
          brief,
          currentAsset,
          siblingAssets,
          strategyContext: strategyRow?.content,
          extraContext: await generationContextFor(supabase, campaign, userId),
        });
        nextContent = {
          variations: parsed.data.variations.map((v, i) =>
            i === data.index ? (result.asset as AdVariation) : v,
          ),
        };
        await persistAssetSnapshotAndUpdate({
          supabase,
          campaignId: data.id,
          userId,
          sectionId: sectionRow.id,
          sectionType: "ads",
          previousContent: sectionRow.content as NonNullable<Json>,
          nextContent: nextContent as NonNullable<Json>,
          isDemo: result.isDemo,
          note: `Snapshot before regenerating ${targetLabel}`,
        });
        return { content: nextContent as Json, isDemo: result.isDemo, notice: result.notice };
      } catch (generationError) {
        throw new Error(aiErrorMessage(generationError));
      }
    } else {
      const parsed = socialSchema.safeParse(sectionRow.content);
      if (!parsed.success) throw new Error("Saved social posts could not be read.");
      const item = parsed.data.posts[data.index];
      if (!item) throw new Error("That social post no longer exists.");
      currentAsset = item;
      siblingAssets = parsed.data.posts.filter((_, i) => i !== data.index);
      targetLabel = item.platform ? `${item.platform} post` : `Social post ${data.index + 1}`;
      try {
        const result = await regenerateAsset({
          sectionType: "social",
          brief,
          currentAsset,
          siblingAssets,
          strategyContext: strategyRow?.content,
          extraContext: await generationContextFor(supabase, campaign, userId),
        });
        nextContent = {
          posts: parsed.data.posts.map((p, i) =>
            i === data.index ? (result.asset as SocialPost) : p,
          ),
        };
        await persistAssetSnapshotAndUpdate({
          supabase,
          campaignId: data.id,
          userId,
          sectionId: sectionRow.id,
          sectionType: "social",
          previousContent: sectionRow.content as NonNullable<Json>,
          nextContent: nextContent as NonNullable<Json>,
          isDemo: result.isDemo,
          note: `Snapshot before regenerating ${targetLabel}`,
        });
        return { content: nextContent as Json, isDemo: result.isDemo, notice: result.notice };
      } catch (generationError) {
        throw new Error(aiErrorMessage(generationError));
      }
    }
  });

async function persistAssetSnapshotAndUpdate(args: {
  supabase: Parameters<typeof Object>[0] extends never
    ? never
    : import("@supabase/supabase-js").SupabaseClient<
        import("@/integrations/supabase/types").Database
      >;
  campaignId: string;
  userId: string;
  sectionId: string;
  sectionType: "ads" | "social";
  previousContent: NonNullable<Json>;
  nextContent: NonNullable<Json>;
  isDemo: boolean;
  note: string;
}) {
  const { error: snapshotError } = await args.supabase.from("campaign_section_versions").insert({
    campaign_id: args.campaignId,
    user_id: args.userId,
    section_type: args.sectionType,
    content: args.previousContent,
    source: "regenerate-asset",
    note: args.note,
  });
  if (snapshotError) throw new Error(snapshotError.message);

  const { error: updateError } = await args.supabase
    .from("campaign_sections")
    .update({ content: args.nextContent, is_demo: args.isDemo })
    .eq("id", args.sectionId)
    .eq("user_id", args.userId);
  if (updateError) throw new Error(updateError.message);

  await syncCampaignTimestampAndDemo(args.supabase, args.campaignId, args.userId);
}

export const regenerateCampaignSection = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ id: z.string().uuid(), sectionType: sectionTypeSchema }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { regenerateSection, aiErrorMessage } = await import("./ai/generator.server");
    const { generationContextFor } = await import("./ai/context.server");

    const { data: campaign, error } = await supabase
      .from("campaigns")
      .select("*")
      .eq("id", data.id)
      .eq("user_id", userId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!campaign) throw new Error("Campaign not found");

    const [{ data: strategyRow }, { data: existingSection }] = await Promise.all([
      supabase
        .from("campaign_sections")
        .select("content")
        .eq("campaign_id", data.id)
        .eq("user_id", userId)
        .eq("section_type", "strategy")
        .maybeSingle(),
      supabase
        .from("campaign_sections")
        .select("content")
        .eq("campaign_id", data.id)
        .eq("user_id", userId)
        .eq("section_type", data.sectionType)
        .maybeSingle(),
    ]);

    const brief: CampaignBrief = {
      name: campaign.name,
      product: campaign.product as CampaignBrief["product"],
      objective: campaign.objective as CampaignBrief["objective"],
      audience: campaign.audience as CampaignBrief["audience"],
      style: campaign.style as CampaignBrief["style"],
    };

    try {
      const result = await regenerateSection(
        data.sectionType,
        brief,
        data.sectionType === "strategy" ? undefined : strategyRow?.content,
        await generationContextFor(supabase, campaign, userId),
      );

      if (existingSection) {
        const { error: snapshotError } = await supabase.from("campaign_section_versions").insert({
          campaign_id: data.id,
          user_id: userId,
          section_type: data.sectionType,
          content: existingSection.content as NonNullable<Json>,
          source: "regenerate-section",
          note: "Snapshot before regenerating section",
        });
        if (snapshotError) throw new Error(snapshotError.message);
      }

      const { error: upsertError } = await supabase.from("campaign_sections").upsert(
        {
          campaign_id: data.id,
          user_id: userId,
          section_type: result.sectionType,
          content: result.content as NonNullable<Json>,
          is_demo: result.isDemo,
        },
        { onConflict: "campaign_id,section_type" },
      );
      if (upsertError) throw new Error(upsertError.message);

      await syncCampaignTimestampAndDemo(supabase, data.id, userId);

      return { content: result.content as Json, isDemo: result.isDemo, notice: result.notice };
    } catch (generationError) {
      throw new Error(aiErrorMessage(generationError));
    }
  });
