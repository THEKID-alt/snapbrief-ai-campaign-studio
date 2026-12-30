import { SECTION_TYPES } from "@/lib/campaign-schema";

export type CampaignSummary = {
  id: string;
  name: string;
  status: string;
  is_demo: boolean;
  created_at: string;
  updated_at: string;
  generated_at: string | null;
  section_count: number;
  total_sections: number;
  asset_count: number;
  product: unknown;
};

export const RECENTLY_UPDATED_DAYS = 7;

export type CampaignCategory = "needsAttention" | "drafts" | "recentlyUpdated";

export type SuggestedAction = {
  label: string;
  description: string;
};

/** A campaign needs attention when it failed, is stuck generating, or is missing sections. */
export function campaignNeedsAttention(campaign: CampaignSummary): boolean {
  return (
    campaign.status === "error" ||
    campaign.status === "generating" ||
    campaign.section_count < campaign.total_sections
  );
}

/** A draft is a campaign that has not been generated yet. */
export function isDraft(campaign: CampaignSummary): boolean {
  return campaign.status === "draft";
}

/** True when the campaign was updated within `withinDays` of `now`. */
export function isRecentlyUpdated(
  campaign: CampaignSummary,
  now: Date,
  withinDays: number = RECENTLY_UPDATED_DAYS,
): boolean {
  const updated = new Date(campaign.updated_at);
  if (Number.isNaN(updated.getTime())) return false;
  const diffDays = (now.getTime() - updated.getTime()) / (1000 * 60 * 60 * 24);
  return diffDays >= 0 && diffDays <= withinDays;
}

export function missingSectionCount(campaign: CampaignSummary): number {
  return Math.max(0, campaign.total_sections - campaign.section_count);
}

/** One suggested next action for a campaign, in priority order. */
export function suggestedAction(campaign: CampaignSummary): SuggestedAction {
  if (campaign.status === "error") {
    return {
      label: "Retry generation",
      description: "The last generation failed. Regenerate the campaign.",
    };
  }
  if (campaign.status === "generating") {
    return {
      label: "Check generation status",
      description: "Generation is still in progress. Check back shortly.",
    };
  }
  if (campaign.status === "draft") {
    return {
      label: "Generate campaign content",
      description: "Create the campaign's content sections.",
    };
  }
  const missing = missingSectionCount(campaign);
  if (missing > 0) {
    return {
      label: "Generate missing sections",
      description: `Add ${missing} missing channel(s).`,
    };
  }
  return {
    label: "Review campaign",
    description: "Campaign is ready. Open it to review or export.",
  };
}

export type CategorizedCampaigns = {
  needsAttention: CampaignSummary[];
  drafts: CampaignSummary[];
  recentlyUpdated: CampaignSummary[];
};

export function categorizeCampaigns(campaigns: CampaignSummary[], now: Date): CategorizedCampaigns {
  return {
    needsAttention: campaigns.filter(campaignNeedsAttention),
    drafts: campaigns.filter(isDraft),
    recentlyUpdated: campaigns.filter((campaign) => isRecentlyUpdated(campaign, now)),
  };
}

export function sortByUpdatedAt(campaigns: CampaignSummary[]): CampaignSummary[] {
  return [...campaigns].sort(
    (a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime(),
  );
}

export const TOTAL_CHANNELS = SECTION_TYPES.length;
