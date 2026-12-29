import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Json } from "@/integrations/supabase/types";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { isOwnedStoragePath } from "./campaign-ownership";

/**
 * Creative Studio asset layer: real generation jobs, private storage, signed
 * previews and lifecycle actions. Nothing here ever fabricates media — if a
 * provider is missing the caller gets a NOT CONFIGURED error.
 */

const ASSET_BUCKET = "campaign-assets";

export const listCampaignAssets = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ campaignId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase
      .from("campaign_assets")
      .select("*")
      .eq("campaign_id", data.campaignId)
      .eq("user_id", context.userId)
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) throw new Error(error.message);

    const assets = await Promise.all(
      (rows ?? []).map(async (row) => {
        let url: string | null = null;
        if (row.storage_path) {
          const { data: signed } = await context.supabase.storage
            .from(ASSET_BUCKET)
            .createSignedUrl(row.storage_path, 60 * 60);
          url = signed?.signedUrl ?? null;
        }
        return { ...row, url };
      }),
    );
    return assets;
  });

/** Turns the AI asset plan into real pending asset rows the studio can generate. */
export const syncPlannedAssets = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ campaignId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { assetPlanSchema } = await import("./intelligence-schema");
    const { data: campaign, error } = await context.supabase
      .from("campaigns")
      .select("asset_plan")
      .eq("id", data.campaignId)
      .eq("user_id", context.userId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    const parsed = assetPlanSchema.safeParse(campaign?.asset_plan ?? null);
    if (!parsed.success || parsed.data.items.length === 0) return { created: 0 };

    const { data: existing } = await context.supabase
      .from("campaign_assets")
      .select("name")
      .eq("campaign_id", data.campaignId)
      .eq("user_id", context.userId);
    const seen = new Set((existing ?? []).map((row) => row.name));

    const rows = parsed.data.items
      .filter((item) => !seen.has(item.title))
      .map((item) => ({
        campaign_id: data.campaignId,
        user_id: context.userId,
        kind: item.kind,
        purpose: item.purpose,
        name: item.title,
        status: "pending",
        prompt: item.prompt,
        aspect_ratio: item.aspectRatio,
        metadata: { source: "asset-plan", description: item.description } as NonNullable<Json>,
      }));
    if (!rows.length) return { created: 0 };

    const { error: insertError } = await context.supabase.from("campaign_assets").insert(rows);
    if (insertError) throw new Error(insertError.message);
    return { created: rows.length };
  });

export const createAssetSlot = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        campaignId: z.string().uuid(),
        name: z.string().min(2).max(160),
        purpose: z.string().min(2).max(120),
        prompt: z.string().max(4000).default(""),
        aspectRatio: z.string().max(16).default("1:1"),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.supabase
      .from("campaign_assets")
      .insert({
        campaign_id: data.campaignId,
        user_id: context.userId,
        kind: "image",
        purpose: data.purpose,
        name: data.name,
        status: "pending",
        prompt: data.prompt || null,
        aspect_ratio: data.aspectRatio,
        metadata: { source: "manual" } as NonNullable<Json>,
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    return { id: row.id };
  });

/**
 * Real image generation: writes/refines the prompt with the director, calls the
 * configured image provider (Cloudflare Workers AI FLUX or the Lovable gateway
 * Gemini model), stores the image privately and records the job.
 */
export const generateAssetImage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        assetId: z.string().uuid(),
        instruction: z.string().max(1000).optional(),
        /** true = keep the existing row, false = write a new variation row. */
        asVariation: z.boolean().default(false),
        useProductImages: z.boolean().default(true),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { imageProviderConfigured, resolveImageProvider, generateImage, base64ToBytes } =
      await import("./providers/image.server");
    const { campaignContext, loadProductImages } = await import("./ai/context.server");
    const { writeMediaPrompt } = await import("./ai/director.server");
    const { aiErrorMessage } = await import("./ai/generator.server");

    if (!imageProviderConfigured()) {
      throw new Error(
        "NOT CONFIGURED: image generation is unavailable. Add LOVABLE_API_KEY, or both CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN, in Project Settings → Secrets.",
      );
    }
    const imageProviderKind = resolveImageProvider() ?? "unknown";

    const { data: source, error: loadError } = await supabase
      .from("campaign_assets")
      .select("*")
      .eq("id", data.assetId)
      .eq("user_id", userId)
      .maybeSingle();
    if (loadError) throw new Error(loadError.message);
    if (!source) throw new Error("Asset not found");
    if (source.kind !== "image")
      throw new Error("Only image assets can be generated in this pass.");

    // Variations get their own row so the original stays intact.
    let targetId = source.id;
    if (data.asVariation) {
      const { data: variation, error: variationError } = await supabase
        .from("campaign_assets")
        .insert({
          campaign_id: source.campaign_id,
          user_id: userId,
          kind: "image",
          purpose: source.purpose,
          name: `${source.name} (v${source.version + 1})`,
          status: "generating",
          prompt: source.prompt,
          aspect_ratio: source.aspect_ratio,
          version: source.version + 1,
          parent_asset_id: source.id,
          metadata: { source: "variation", instruction: data.instruction ?? "" } as NonNullable<Json>,
        })
        .select("id")
        .single();
      if (variationError) throw new Error(variationError.message);
      targetId = variation.id;
    } else {
      await supabase
        .from("campaign_assets")
        .update({ status: "generating", error: null })
        .eq("id", targetId)
        .eq("user_id", userId);
    }

    const fail = async (message: string) => {
      await supabase
        .from("campaign_assets")
        .update({ status: "failed", error: message })
        .eq("id", targetId)
        .eq("user_id", userId);
      await supabase.from("provider_usage_events").insert({
        user_id: userId,
        campaign_id: source.campaign_id,
        provider: imageProviderKind,
        kind: "image",
        status: "failed",
        error: message,
      });
      throw new Error(message);
    };

    try {
      const { ctx } = await campaignContext(supabase, source.campaign_id, userId);

      let prompt = (source.prompt ?? "").trim();
      if (!prompt || data.instruction) {
        prompt = await writeMediaPrompt(ctx, {
          kind: "image",
          purpose: `${source.purpose} — ${source.name}`,
          extra: [prompt ? `Existing prompt: ${prompt}` : "", data.instruction ?? ""]
            .filter(Boolean)
            .join("\n"),
        });
      }

      const references = data.useProductImages
        ? await loadProductImages(supabase, source.campaign_id, userId, 2)
        : [];

      const image = await generateImage({
        prompt,
        aspectRatio: source.aspect_ratio ?? "1:1",
        referenceImages: references,
      });

      const bytes = base64ToBytes(image.base64);
      // Cloudflare FLUX returns JPEG; the gateway returns PNG. Keep the stored
      // file extension consistent with the actual mime type.
      const extension = image.mimeType === "image/jpeg" ? "jpg" : "png";
      const path = `${userId}/${source.campaign_id}/${targetId}.${extension}`;
      const { error: uploadError } = await supabase.storage
        .from(ASSET_BUCKET)
        .upload(path, bytes, { contentType: image.mimeType, upsert: true });
      if (uploadError)
        return await fail(`Could not store the generated image: ${uploadError.message}`);

      const { error: updateError } = await supabase
        .from("campaign_assets")
        .update({
          status: "ready",
          storage_path: path,
          mime_type: image.mimeType,
          size_bytes: bytes.byteLength,
          provider: image.provider,
          model: image.model,
          prompt,
          error: null,
        })
        .eq("id", targetId)
        .eq("user_id", userId);
      if (updateError) return await fail(updateError.message);

      await supabase.from("provider_usage_events").insert({
        user_id: userId,
        campaign_id: source.campaign_id,
        provider: image.provider,
        model: image.model,
        kind: "image",
        status: "succeeded",
        metadata: { assetId: targetId } as NonNullable<Json>,
      });

      const { data: signed } = await supabase.storage
        .from(ASSET_BUCKET)
        .createSignedUrl(path, 60 * 60);

      return {
        id: targetId,
        url: signed?.signedUrl ?? null,
        model: image.model,
        prompt,
        notice: image.notice ?? null,
      };
    } catch (error) {
      return await fail(aiErrorMessage(error));
    }
  });

/* ---------------- User uploads (finished images and videos) ---------------- */

/**
 * Upload policy for finished assets the user brings themselves. The client
 * checks type and size for fast feedback, but the server re-validates
 * everything — campaign ownership, storage-path ownership, allowed file type
 * and the file's real size in storage — before a row is written. Uploads are
 * always labelled `provider: "user-upload"` so they are never mistaken for
 * AI-generated media.
 */
export const UPLOAD_ALLOWED_MIME_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "video/mp4",
  "video/webm",
] as const;

/** App-level size caps in bytes, enforced server-side. */
export const UPLOAD_MAX_BYTES = { image: 25 * 1024 * 1024, video: 100 * 1024 * 1024 } as const;

export type UploadKind = "image" | "video";

/** Maps an allowed MIME type to an asset kind. Null when the type is not allowed. */
export function uploadKindFor(mimeType: string): UploadKind | null {
  if (mimeType === "image/png" || mimeType === "image/jpeg" || mimeType === "image/webp") {
    return "image";
  }
  if (mimeType === "video/mp4" || mimeType === "video/webm") return "video";
  return null;
}

export type UploadValidation =
  | { ok: true; kind: UploadKind }
  | { ok: false; error: string };

/** Pure checks: storage-path ownership, allowed file type, claimed size. */
export function validateUploadedAsset(args: {
  storagePath: string;
  userId: string;
  mimeType: string;
  claimedSizeBytes: number;
}): UploadValidation {
  if (!isOwnedStoragePath(args.storagePath, args.userId)) {
    return { ok: false, error: "Invalid storage path for this account." };
  }
  const kind = uploadKindFor(args.mimeType);
  if (!kind) {
    return {
      ok: false,
      error: `Unsupported file type "${args.mimeType}". Upload a PNG, JPEG or WebP image, or an MP4 or WebM video.`,
    };
  }
  if (!Number.isFinite(args.claimedSizeBytes) || args.claimedSizeBytes <= 0) {
    return { ok: false, error: "The file is empty or its size could not be determined." };
  }
  const maxBytes = UPLOAD_MAX_BYTES[kind];
  if (args.claimedSizeBytes > maxBytes) {
    return {
      ok: false,
      error: `This ${kind} is larger than the ${Math.round(maxBytes / (1024 * 1024))} MB limit.`,
    };
  }
  return { ok: true, kind };
}

/** Strips characters that must never appear in a stored display name. */
export function sanitizeUploadName(fileName: string): string {
  const cleaned = fileName.replace(/[/\\<>:"|?*\u0000-\u001F]/g, "_").trim();
  return (cleaned || "Uploaded asset").slice(0, 160);
}

/**
 * Records a file that the client already uploaded through the user's own
 * storage session into the campaign's asset list. Verifies campaign ownership,
 * path ownership, file type and the file's real size in storage before writing
 * the row. Never fabricates content — if verification fails, nothing is saved.
 */
export const registerUploadedAsset = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        campaignId: z.string().uuid(),
        storagePath: z.string().min(3).max(512),
        fileName: z.string().min(1).max(200),
        mimeType: z.string().max(120),
        sizeBytes: z.number().int().nonnegative(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    // 1. The campaign must exist and belong to this user.
    const { data: campaign, error: campaignError } = await supabase
      .from("campaigns")
      .select("id")
      .eq("id", data.campaignId)
      .eq("user_id", userId)
      .maybeSingle();
    if (campaignError) throw new Error(campaignError.message);
    if (!campaign) throw new Error("Campaign not found");

    // 2. Path ownership, allowed file type and claimed size.
    const check = validateUploadedAsset({
      storagePath: data.storagePath,
      userId,
      mimeType: data.mimeType,
      claimedSizeBytes: data.sizeBytes,
    });
    if (!check.ok) throw new Error(check.error);

    // 3. Confirm the object really exists in storage and use its real size.
    const separator = data.storagePath.lastIndexOf("/");
    const folder = data.storagePath.slice(0, separator);
    const objectName = data.storagePath.slice(separator + 1);
    const { data: objects, error: listError } = await supabase.storage
      .from(ASSET_BUCKET)
      .list(folder, { search: objectName, limit: 50 });
    if (listError) {
      throw new Error(`Could not verify the uploaded file: ${listError.message}`);
    }
    const object = objects?.find((candidate) => candidate.name === objectName);
    if (!object) {
      throw new Error("The uploaded file was not found in storage. Please upload it again.");
    }
    const realSize =
      typeof object.metadata?.size === "number" ? object.metadata.size : data.sizeBytes;
    const maxBytes = UPLOAD_MAX_BYTES[check.kind];
    if (realSize > maxBytes) {
      throw new Error(
        `The uploaded file is larger than the ${Math.round(maxBytes / (1024 * 1024))} MB ${check.kind} limit.`,
      );
    }

    // 4. Write the row — clearly labelled as a user upload, never AI-generated.
    const { data: row, error: insertError } = await supabase
      .from("campaign_assets")
      .insert({
        campaign_id: data.campaignId,
        user_id: userId,
        kind: check.kind,
        purpose: "upload",
        name: sanitizeUploadName(data.fileName),
        status: "ready",
        provider: "user-upload",
        storage_path: data.storagePath,
        mime_type: data.mimeType,
        size_bytes: realSize,
        metadata: { source: "user-upload", original_name: data.fileName } as NonNullable<Json>,
      })
      .select("id")
      .single();
    if (insertError) throw new Error(insertError.message);
    return { id: row.id, kind: check.kind };
  });

export const deleteAsset = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ assetId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: row } = await context.supabase
      .from("campaign_assets")
      .select("storage_path")
      .eq("id", data.assetId)
      .eq("user_id", context.userId)
      .maybeSingle();
    if (row?.storage_path) {
      await context.supabase.storage.from(ASSET_BUCKET).remove([row.storage_path]);
    }
    const { error } = await context.supabase
      .from("campaign_assets")
      .delete()
      .eq("id", data.assetId)
      .eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** "Use in campaign": marks the asset as the selected creative for its purpose. */
export const setAssetSelected = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ assetId: z.string().uuid(), selected: z.boolean() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: row, error: loadError } = await context.supabase
      .from("campaign_assets")
      .select("campaign_id, purpose")
      .eq("id", data.assetId)
      .eq("user_id", context.userId)
      .maybeSingle();
    if (loadError) throw new Error(loadError.message);
    if (!row) throw new Error("Asset not found");

    if (data.selected) {
      await context.supabase
        .from("campaign_assets")
        .update({ is_selected: false })
        .eq("campaign_id", row.campaign_id)
        .eq("user_id", context.userId)
        .eq("purpose", row.purpose);
    }

    const { error } = await context.supabase
      .from("campaign_assets")
      .update({ is_selected: data.selected })
      .eq("id", data.assetId)
      .eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
