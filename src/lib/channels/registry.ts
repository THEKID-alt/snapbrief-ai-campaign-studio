import { SECTION_LABELS, SECTION_TYPES, type SectionType } from "@/lib/campaign-schema";

/**
 * Channel registry and distribution adapter boundary.
 *
 * Keeps campaign content channels (strategy + multi-channel assets) and future
 * outbound distribution adapters (such as WhatsApp Business) decoupled behind
 * one typed contract so new delivery channels can be added without refactoring
 * campaign storage or generation.
 */

export type ChannelGranularity = "single" | "multi";

export type CampaignChannelDescriptor = {
  id: SectionType;
  label: string;
  formatLabel: string;
  group: "foundation" | "channel";
  granularity: ChannelGranularity;
  supportsPerAssetRegenerate: boolean;
  assetNoun: string;
};

export const CAMPAIGN_CHANNELS: readonly CampaignChannelDescriptor[] = [
  {
    id: "strategy",
    label: "Strategy",
    formatLabel: "Campaign brief",
    group: "foundation",
    granularity: "single",
    supportsPerAssetRegenerate: false,
    assetNoun: "brief",
  },
  {
    id: "ads",
    label: "Ads",
    formatLabel: "Paid ad variation",
    group: "channel",
    granularity: "multi",
    supportsPerAssetRegenerate: true,
    assetNoun: "ad",
  },
  {
    id: "social",
    label: "Social",
    formatLabel: "Social post",
    group: "channel",
    granularity: "multi",
    supportsPerAssetRegenerate: true,
    assetNoun: "post",
  },
  {
    id: "email",
    label: "Email",
    formatLabel: "Marketing email",
    group: "channel",
    granularity: "single",
    supportsPerAssetRegenerate: false,
    assetNoun: "email",
  },
  {
    id: "video",
    label: "Video",
    formatLabel: "Storyboard scene",
    group: "channel",
    granularity: "multi",
    supportsPerAssetRegenerate: false,
    assetNoun: "scene",
  },
  {
    id: "landing",
    label: "Landing Page",
    formatLabel: "Landing page copy",
    group: "channel",
    granularity: "single",
    supportsPerAssetRegenerate: false,
    assetNoun: "page",
  },
] as const;

export type DistributionAdapterId = "whatsapp_business";

export type ChannelDistributionPayload = {
  campaignId: string;
  headline: string;
  body: string;
  cta?: string;
};

export type ChannelDistributionAdapter = {
  id: DistributionAdapterId;
  label: string;
  status: "planned" | "active";
  configured: boolean;
  requiredSecrets: readonly string[];
  capabilities: readonly string[];
  formatPreview: (payload: ChannelDistributionPayload) => string;
};

/**
 * Planned outbound distribution boundary for WhatsApp Business.
 * No API credentials or live messaging calls are implemented yet.
 */
export const WHATSAPP_BUSINESS_ADAPTER: ChannelDistributionAdapter = {
  id: "whatsapp_business",
  label: "WhatsApp Business",
  status: "planned",
  configured: false,
  requiredSecrets: ["WHATSAPP_ACCESS_TOKEN", "WHATSAPP_PHONE_NUMBER_ID"],
  capabilities: ["template_messages", "campaign_broadcasts"],
  formatPreview: ({ headline, body, cta }) =>
    [headline.trim(), body.trim(), cta?.trim()].filter(Boolean).join("\n\n"),
};

export const CHANNEL_DISTRIBUTION_ADAPTERS: readonly ChannelDistributionAdapter[] = [
  WHATSAPP_BUSINESS_ADAPTER,
] as const;

/** Counts individual editable assets inside a generated section for tab badges. */
export function countSectionAssets(section: SectionType, content: unknown): number | null {
  if (!content || typeof content !== "object") return null;
  const record = content as Record<string, unknown>;
  if (section === "ads" && Array.isArray(record["variations"])) return record["variations"].length;
  if (section === "social" && Array.isArray(record["posts"])) return record["posts"].length;
  if (section === "video" && Array.isArray(record["scenes"])) return record["scenes"].length;
  return null;
}

/** Returns channel types that have not been generated yet, keeping strategy first. */
export function getMissingSections(existingTypes: ReadonlyArray<string>): SectionType[] {
  const present = new Set(existingTypes);
  return SECTION_TYPES.filter((type) => !present.has(type));
}

/** Summarizes generated channel coverage and total editable assets for a campaign. */
export function summarizeCampaignAssets(
  sections: ReadonlyArray<{ section_type: string; content: unknown }>,
): { generatedChannels: number; totalChannels: number; totalAssets: number } {
  const seen = new Set<SectionType>();
  let totalAssets = 0;
  for (const row of sections) {
    const type = row.section_type as SectionType;
    if (!SECTION_TYPES.includes(type) || seen.has(type)) continue;
    seen.add(type);
    const multiCount = countSectionAssets(type, row.content);
    totalAssets += multiCount ?? 1;
  }
  return {
    generatedChannels: seen.size,
    totalChannels: SECTION_TYPES.length,
    totalAssets,
  };
}

export type AssetSaveState = "saved" | "dirty" | "new";

/** Determines whether a single editable item inside a multi-asset channel is new, edited, or saved. */
export function getAssetSaveState(
  currentItem: unknown,
  savedItems: ReadonlyArray<unknown> | undefined,
  index: number,
): AssetSaveState {
  if (!savedItems) return "saved";
  if (index >= savedItems.length) return "new";
  return JSON.stringify(currentItem) === JSON.stringify(savedItems[index]) ? "saved" : "dirty";
}

/** Matches dashboard status filter pills, grouping interrupted ("generating") campaigns with "error". */
export function matchesCampaignStatusFilter(
  campaignStatus: string,
  filter: "all" | "draft" | "ready" | "error",
): boolean {
  if (filter === "all") return true;
  if (filter === "error") return campaignStatus === "error" || campaignStatus === "generating";
  return campaignStatus === filter;
}

/** Formats an actionable error message when a multi-channel generation only partially succeeds. */
export function formatPartialGenerationError(
  savedCount: number,
  totalRequested: number,
  failed: ReadonlyArray<{ sectionType: SectionType; message: string }>,
): string {
  const failedNames = failed.map((item) => SECTION_LABELS[item.sectionType]).join(", ");
  const firstReason = failed[0]?.message ?? "Generation failed.";
  if (savedCount === 0) {
    return `Could not generate ${failedNames}. ${firstReason}`;
  }
  return `Saved ${savedCount} of ${totalRequested} channels, but ${failedNames} failed (${firstReason}). Use "Generate missing assets" to finish without overwriting saved work.`;
}
