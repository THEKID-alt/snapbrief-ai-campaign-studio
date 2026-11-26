import type { SectionType } from "@/lib/campaign-schema";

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
  group: "foundation" | "channel";
  granularity: ChannelGranularity;
  supportsPerAssetRegenerate: boolean;
  assetNoun: string;
};

export const CAMPAIGN_CHANNELS: readonly CampaignChannelDescriptor[] = [
  {
    id: "strategy",
    label: "Strategy",
    group: "foundation",
    granularity: "single",
    supportsPerAssetRegenerate: false,
    assetNoun: "brief",
  },
  {
    id: "ads",
    label: "Ads",
    group: "channel",
    granularity: "multi",
    supportsPerAssetRegenerate: true,
    assetNoun: "ad",
  },
  {
    id: "social",
    label: "Social",
    group: "channel",
    granularity: "multi",
    supportsPerAssetRegenerate: true,
    assetNoun: "post",
  },
  {
    id: "email",
    label: "Email",
    group: "channel",
    granularity: "single",
    supportsPerAssetRegenerate: false,
    assetNoun: "email",
  },
  {
    id: "video",
    label: "Video",
    group: "channel",
    granularity: "multi",
    supportsPerAssetRegenerate: false,
    assetNoun: "scene",
  },
  {
    id: "landing",
    label: "Landing Page",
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
