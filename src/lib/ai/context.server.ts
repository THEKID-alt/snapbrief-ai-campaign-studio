/**
 * Loads persisted campaign + profile state and turns it into the single
 * DirectorContext handed to every AI stage (the consistency engine).
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

import type { DirectorContext } from "./director.server";
import type { ImagePart } from "./gemini.server";

type Client = SupabaseClient<Database>;

export type CampaignRow = Database["public"]["Tables"]["campaigns"]["Row"];

export async function loadCampaign(
  supabase: Client,
  id: string,
  userId: string,
): Promise<CampaignRow> {
  const { data, error } = await supabase
    .from("campaigns")
    .select("*")
    .eq("id", id)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Campaign not found");
  return data;
}

export async function loadBrandKit(supabase: Client, userId: string): Promise<unknown> {
  const { data } = await supabase
    .from("profiles")
    .select("brand_kit, brand_name, brand_description, default_brand_tone, default_target_audience")
    .eq("id", userId)
    .maybeSingle();
  if (!data) return null;
  const kit = (data.brand_kit ?? {}) as Record<string, unknown>;
  return {
    ...kit,
    brandName: kit["brandName"] || data.brand_name || "",
    description: kit["description"] || data.brand_description || "",
    tone: kit["tone"] || data.default_brand_tone || "",
    audience: kit["audience"] || data.default_target_audience || "",
  };
}

export function toContext(campaign: CampaignRow, brandKit: unknown): DirectorContext {
  return {
    campaignName: campaign.name,
    product: (campaign.product ?? {}) as Record<string, unknown>,
    objective: (campaign.objective ?? {}) as Record<string, unknown>,
    audience: (campaign.audience ?? {}) as Record<string, unknown>,
    style: (campaign.style ?? {}) as Record<string, unknown>,
    productUrl: campaign.product_url,
    extraNotes: campaign.extra_notes,
    intelligence: campaign.intelligence,
    persona: campaign.persona,
    brief: campaign.brief,
    creativeBible: campaign.creative_bible,
    brandKit,
    answers: (campaign.answers ?? {}) as Record<string, string>,
  };
}

/** Convenience: campaign + brand kit + context in one call. */
export async function campaignContext(
  supabase: Client,
  id: string,
  userId: string,
): Promise<{ campaign: CampaignRow; ctx: DirectorContext }> {
  const [campaign, brandKit] = await Promise.all([
    loadCampaign(supabase, id, userId),
    loadBrandKit(supabase, userId),
  ]);
  return { campaign, ctx: toContext(campaign, brandKit) };
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

/** Downloads the campaign's uploaded product images as inline model input. */
export async function loadProductImages(
  supabase: Client,
  campaignId: string,
  userId: string,
  limit = 4,
): Promise<ImagePart[]> {
  const { data: rows } = await supabase
    .from("campaign_images")
    .select("storage_path, content_type")
    .eq("campaign_id", campaignId)
    .eq("user_id", userId)
    .order("created_at", { ascending: true })
    .limit(limit);

  const parts: ImagePart[] = [];
  for (const row of rows ?? []) {
    const { data: file } = await supabase.storage.from("product-images").download(row.storage_path);
    if (!file) continue;
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (bytes.byteLength === 0 || bytes.byteLength > 6 * 1024 * 1024) continue;
    parts.push({ mimeType: row.content_type ?? "image/png", base64: bytesToBase64(bytes) });
  }
  return parts;
}

/**
 * Compact brand + creative-bible + brief context appended to every section
 * generation so the copy pipeline honours the same truth as the director.
 */
export function generationContext(campaign: CampaignRow, brandKit: unknown): string {
  const parts: string[] = [];
  const push = (label: string, value: unknown) => {
    if (value === null || value === undefined) return;
    const text = typeof value === "string" ? value.trim() : JSON.stringify(value);
    if (!text || text === "{}" || text === "[]") return;
    parts.push(`${label}: ${text}`);
  };
  push("Brand kit", brandKit);
  push("Creative bible (must be obeyed)", campaign.creative_bible);
  push("Approved campaign brief", campaign.brief);
  push("Selected marketing angle", campaign.selected_angle);
  push("Customer persona", campaign.persona);
  push("Product intelligence", campaign.intelligence);
  push("User clarifications", campaign.answers);
  push("Extra notes", campaign.extra_notes);
  return parts.join("\n");
}

/** Loads the generation context string for a campaign id. */
export async function generationContextFor(
  supabase: Client,
  campaign: CampaignRow,
  userId: string,
): Promise<string> {
  return generationContext(campaign, await loadBrandKit(supabase, userId));
}
