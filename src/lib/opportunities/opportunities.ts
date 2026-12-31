import { type CampaignSummary } from "@/lib/command/command";

export const STALE_DAYS = 14;

export type OpportunityKind =
  | "failed_generation"
  | "stuck_generation"
  | "draft_unfinished"
  | "missing_channels"
  | "stale_campaign";

export type Opportunity = {
  id: string;
  campaignId: string;
  campaignName: string;
  kind: OpportunityKind;
  priority: "high" | "medium" | "low";
  title: string;
  description: string;
};

const PRIORITY_RANK: Record<Opportunity["priority"], number> = {
  high: 0,
  medium: 1,
  low: 2,
};

/** Detects opportunities from the user's existing campaigns. Pure, rule-based. */
export function detectOpportunities(
  campaigns: CampaignSummary[],
  now: Date,
  staleDays: number = STALE_DAYS,
): Opportunity[] {
  const results: Opportunity[] = [];
  for (const campaign of campaigns) {
    if (campaign.status === "error") {
      results.push({
        id: `${campaign.id}:failed`,
        campaignId: campaign.id,
        campaignName: campaign.name,
        kind: "failed_generation",
        priority: "high",
        title: "Retry failed generation",
        description: "The last generation failed. Regenerate this campaign.",
      });
    }
    if (campaign.status === "generating") {
      results.push({
        id: `${campaign.id}:stuck`,
        campaignId: campaign.id,
        campaignName: campaign.name,
        kind: "stuck_generation",
        priority: "high",
        title: "Check stuck generation",
        description: "Generation is still in progress. Check back shortly.",
      });
    }
    if (campaign.status === "draft") {
      results.push({
        id: `${campaign.id}:draft`,
        campaignId: campaign.id,
        campaignName: campaign.name,
        kind: "draft_unfinished",
        priority: "medium",
        title: "Finish draft",
        description: "This campaign has not been generated yet.",
      });
    }
    const missing = Math.max(0, campaign.total_sections - campaign.section_count);
    if (missing > 0 && campaign.status !== "draft") {
      results.push({
        id: `${campaign.id}:missing`,
        campaignId: campaign.id,
        campaignName: campaign.name,
        kind: "missing_channels",
        priority: "medium",
        title: "Complete missing channels",
        description: `Add ${missing} missing channel(s) to this campaign.`,
      });
    }
    const updated = new Date(campaign.updated_at);
    if (!Number.isNaN(updated.getTime()) && campaign.status === "ready") {
      const diffDays = (now.getTime() - updated.getTime()) / (1000 * 60 * 60 * 24);
      if (diffDays >= staleDays) {
        results.push({
          id: `${campaign.id}:stale`,
          campaignId: campaign.id,
          campaignName: campaign.name,
          kind: "stale_campaign",
          priority: "low",
          title: "Revisit campaign",
          description: `Not updated in ${Math.floor(diffDays)} days. Review or refresh it.`,
        });
      }
    }
  }
  return results.sort((a, b) => {
    const priorityDiff = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
    if (priorityDiff !== 0) return priorityDiff;
    return a.campaignName.localeCompare(b.campaignName);
  });
}

/** True when there are no opportunities (clean slate). */
export function hasOpportunities(opportunities: Opportunity[]): boolean {
  return opportunities.length > 0;
}

/** Groups opportunities by priority for display. */
export function groupByPriority(opportunities: Opportunity[]): {
  high: Opportunity[];
  medium: Opportunity[];
  low: Opportunity[];
} {
  return {
    high: opportunities.filter((o) => o.priority === "high"),
    medium: opportunities.filter((o) => o.priority === "medium"),
    low: opportunities.filter((o) => o.priority === "low"),
  };
}
