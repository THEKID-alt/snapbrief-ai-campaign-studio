import type { CampaignSummary } from "@/lib/command/command";

export const WEEKLY_PLAN_DAYS = 7;
export const OLD_CAMPAIGN_DAYS = 14;

export type WeeklyActionKind = "fix_error" | "finish_draft" | "post_ready" | "review_old";

export type WeeklyActionItem = {
  id: string;
  dayIndex: number;
  dayLabel: string;
  kind: WeeklyActionKind;
  kindLabel: string;
  title: string;
  description: string;
  campaignId: string;
  campaignName: string;
};

export const WEEKLY_KIND_LABELS: Record<WeeklyActionKind, string> = {
  fix_error: "Fix error",
  finish_draft: "Finish draft",
  post_ready: "Post ready content",
  review_old: "Review old campaign",
};

const PRIORITY_ORDER: Record<WeeklyActionKind, number> = {
  fix_error: 0,
  finish_draft: 1,
  post_ready: 2,
  review_old: 3,
};

function isOldCampaign(campaign: CampaignSummary, now: Date): boolean {
  const updated = new Date(campaign.updated_at);
  if (Number.isNaN(updated.getTime())) return false;
  const ageDays = (now.getTime() - updated.getTime()) / (1000 * 60 * 60 * 24);
  return ageDays >= OLD_CAMPAIGN_DAYS;
}

export function formatPlanDayLabel(now: Date, offsetDays: number): string {
  const date = new Date(now.getTime() + offsetDays * 24 * 60 * 60 * 1000);
  return `Day ${offsetDays + 1} · ${date.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  })}`;
}

export function classifyCampaignForWeek(
  campaign: CampaignSummary,
  now: Date,
): Omit<WeeklyActionItem, "dayIndex" | "dayLabel"> | null {
  if (campaign.status === "error") {
    return {
      id: `fix_error:${campaign.id}`,
      kind: "fix_error",
      kindLabel: WEEKLY_KIND_LABELS.fix_error,
      title: `Fix generation error in ${campaign.name}`,
      description: "Open the campaign workspace to inspect the failed channel and retry.",
      campaignId: campaign.id,
      campaignName: campaign.name,
    };
  }

  if (campaign.status === "generating") {
    return {
      id: `fix_error:${campaign.id}`,
      kind: "fix_error",
      kindLabel: WEEKLY_KIND_LABELS.fix_error,
      title: `Check interrupted generation for ${campaign.name}`,
      description: "Generation did not finish. Open the campaign to resume or retry.",
      campaignId: campaign.id,
      campaignName: campaign.name,
    };
  }

  const missing = Math.max(0, campaign.total_sections - campaign.section_count);
  if (campaign.status === "draft" || missing > 0) {
    const description =
      campaign.status === "draft"
        ? "Complete the brief and generate your initial campaign assets."
        : `Generate the remaining ${missing} missing channel${missing === 1 ? "" : "s"}.`;
    return {
      id: `finish_draft:${campaign.id}`,
      kind: "finish_draft",
      kindLabel: WEEKLY_KIND_LABELS.finish_draft,
      title: `Finish ${campaign.name}`,
      description,
      campaignId: campaign.id,
      campaignName: campaign.name,
    };
  }

  if (campaign.status === "ready") {
    if (isOldCampaign(campaign, now)) {
      return {
        id: `review_old:${campaign.id}`,
        kind: "review_old",
        kindLabel: WEEKLY_KIND_LABELS.review_old,
        title: `Review ${campaign.name}`,
        description: `Not updated in ${OLD_CAMPAIGN_DAYS}+ days. Check if angles or offers need a refresh.`,
        campaignId: campaign.id,
        campaignName: campaign.name,
      };
    }

    return {
      id: `post_ready:${campaign.id}`,
      kind: "post_ready",
      kindLabel: WEEKLY_KIND_LABELS.post_ready,
      title: `Post ready content from ${campaign.name}`,
      description:
        campaign.asset_count > 0
          ? `${campaign.asset_count} asset${campaign.asset_count === 1 ? "" : "s"} ready to copy, schedule, or export.`
          : "All channels are ready to review and publish.",
      campaignId: campaign.id,
      campaignName: campaign.name,
    };
  }

  return null;
}

/**
 * Builds a deterministic 7-day marketing action plan from existing campaigns.
 * Priority: fix errors -> finish drafts -> post ready content -> review old campaigns.
 */
export function buildWeeklyPlan(
  campaigns: readonly CampaignSummary[],
  now: Date = new Date(),
): WeeklyActionItem[] {
  const candidates = campaigns
    .map((campaign) => ({
      campaign,
      item: classifyCampaignForWeek(campaign, now),
    }))
    .filter(
      (entry): entry is { campaign: CampaignSummary; item: Omit<WeeklyActionItem, "dayIndex" | "dayLabel"> } =>
        entry.item !== null,
    );

  candidates.sort((a, b) => {
    const priorityDiff = PRIORITY_ORDER[a.item.kind] - PRIORITY_ORDER[b.item.kind];
    if (priorityDiff !== 0) return priorityDiff;
    const aTime = new Date(a.campaign.updated_at).getTime();
    const bTime = new Date(b.campaign.updated_at).getTime();
    // Review oldest campaigns first; for everything else, surface most recently updated first.
    return a.item.kind === "review_old" ? aTime - bTime : bTime - aTime;
  });

  // Assign day indices across the 7-day window based on action type and index.
  return candidates.map(({ item }, index) => {
    let dayIndex: number;
    if (item.kind === "fix_error") {
      dayIndex = Math.min(index, 1); // Days 1-2
    } else if (item.kind === "finish_draft") {
      dayIndex = Math.min(1 + (index % 3), WEEKLY_PLAN_DAYS - 1); // Days 2-4
    } else if (item.kind === "review_old") {
      dayIndex = 4 + (index % 3); // Days 5-7
    } else {
      dayIndex = 1 + (index % (WEEKLY_PLAN_DAYS - 1)); // Days 2-7
    }

    return {
      ...item,
      dayIndex,
      dayLabel: formatPlanDayLabel(now, dayIndex),
    };
  });
}
