import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Json } from "@/integrations/supabase/types";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

/**
 * "Make it better" for generated campaign sections, with real version history.
 * Every improvement snapshots the current content into
 * campaign_section_versions first, so the original is always recoverable.
 */

const sectionEnum = z.enum(["strategy", "ads", "social", "email", "video", "landing"]);

export const listSectionVersions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ campaignId: z.string().uuid(), sectionType: sectionEnum.optional() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    let query = context.supabase
      .from("campaign_section_versions")
      .select("id, section_type, content, source, note, created_at")
      .eq("campaign_id", data.campaignId)
      .eq("user_id", context.userId)
      .order("created_at", { ascending: false })
      .limit(50);
    if (data.sectionType) query = query.eq("section_type", data.sectionType);
    const { data: rows, error } = await query;
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

/** Snapshots the current section, then replaces it with improved AI output. */
export const improveSectionFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        campaignId: z.string().uuid(),
        sectionType: sectionEnum,
        instruction: z.string().max(1000).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { campaignContext } = await import("./ai/context.server");
    const { improveSection } = await import("./ai/director.server");
    const { aiErrorMessage } = await import("./ai/generator.server");

    const { data: section, error: loadError } = await context.supabase
      .from("campaign_sections")
      .select("id, content")
      .eq("campaign_id", data.campaignId)
      .eq("user_id", context.userId)
      .eq("section_type", data.sectionType)
      .maybeSingle();
    if (loadError) throw new Error(loadError.message);
    if (!section) throw new Error("Generate this section before improving it.");

    const { ctx } = await campaignContext(context.supabase, data.campaignId, context.userId);

    let improved: Json;
    try {
      improved = (await improveSection(ctx, {
        sectionType: data.sectionType,
        current: section.content,
        ...(data.instruction ? { instruction: data.instruction } : {}),
      })) as NonNullable<Json>;
    } catch (error) {
      throw new Error(aiErrorMessage(error));
    }

    // Snapshot the version we are about to replace, so it stays recoverable.
    const { error: versionError } = await context.supabase
      .from("campaign_section_versions")
      .insert({
        campaign_id: data.campaignId,
        user_id: context.userId,
        section_type: data.sectionType,
        content: section.content as NonNullable<Json>,
        source: "make-it-better",
        note: data.instruction ?? "Snapshot before AI improvement",
      });
    if (versionError) throw new Error(versionError.message);

    const { error: updateError } = await context.supabase
      .from("campaign_sections")
      .update({ content: improved, is_demo: false })
      .eq("id", section.id)
      .eq("user_id", context.userId);
    if (updateError) throw new Error(updateError.message);

    const { data: sectionFlags } = await context.supabase
      .from("campaign_sections")
      .select("is_demo")
      .eq("campaign_id", data.campaignId)
      .eq("user_id", context.userId);
    await context.supabase
      .from("campaigns")
      .update({
        updated_at: new Date().toISOString(),
        ...(sectionFlags?.length ? { is_demo: sectionFlags.some((r) => r.is_demo) } : {}),
      })
      .eq("id", data.campaignId)
      .eq("user_id", context.userId);

    return { content: improved };
  });

/** Restores a stored version, snapshotting the current content first. */
export const restoreSectionVersion = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ campaignId: z.string().uuid(), versionId: z.string().uuid() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: version, error } = await context.supabase
      .from("campaign_section_versions")
      .select("section_type, content")
      .eq("id", data.versionId)
      .eq("campaign_id", data.campaignId)
      .eq("user_id", context.userId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!version) throw new Error("That version is no longer available.");

    const { data: section, error: sectionError } = await context.supabase
      .from("campaign_sections")
      .select("id, content")
      .eq("campaign_id", data.campaignId)
      .eq("user_id", context.userId)
      .eq("section_type", version.section_type)
      .maybeSingle();
    if (sectionError) throw new Error(sectionError.message);
    if (!section) throw new Error("This section no longer exists.");

    // Snapshot the version we are about to replace — if this fails we must NOT
    // overwrite the current content, or it would be unrecoverable.
    const { error: snapshotError } = await context.supabase
      .from("campaign_section_versions")
      .insert({
        campaign_id: data.campaignId,
        user_id: context.userId,
        section_type: version.section_type,
        content: section.content as NonNullable<Json>,
        source: "restore",
        note: "Snapshot before restoring an earlier version",
      });
    if (snapshotError) throw new Error(snapshotError.message);

    const { error: updateError } = await context.supabase
      .from("campaign_sections")
      .update({ content: version.content as NonNullable<Json> })
      .eq("id", section.id)
      .eq("user_id", context.userId);
    if (updateError) throw new Error(updateError.message);

    await context.supabase
      .from("campaigns")
      .update({ updated_at: new Date().toISOString() })
      .eq("id", data.campaignId)
      .eq("user_id", context.userId);

    return { sectionType: version.section_type, content: version.content };
  });
