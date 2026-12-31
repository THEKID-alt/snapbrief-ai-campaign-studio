import { test } from "node:test";
import assert from "node:assert/strict";
import type { CampaignSummary } from "@/lib/command/command";
import {
  buildWeeklyPlan,
  classifyCampaignForWeek,
  OLD_CAMPAIGN_DAYS,
  WEEKLY_PLAN_DAYS,
} from "./weekly";

const NOW = new Date("2026-12-31T10:00:00.000Z");

function makeCampaign(overrides: Partial<CampaignSummary> = {}): CampaignSummary {
  return {
    id: "camp-1",
    name: "Spring Coffee Launch",
    status: "ready",
    is_demo: false,
    created_at: "2026-12-20T10:00:00.000Z",
    updated_at: "2026-12-29T10:00:00.000Z",
    generated_at: "2026-12-29T10:00:00.000Z",
    section_count: 6,
    total_sections: 6,
    asset_count: 12,
    product: null,
    ...overrides,
  };
}

test("buildWeeklyPlan returns an empty array when there are no campaigns", () => {
  assert.deepEqual(buildWeeklyPlan([], NOW), []);
});

test("buildWeeklyPlan prioritises errors, then drafts/missing sections, then ready content, then old campaigns", () => {
  const oldDate = new Date(
    NOW.getTime() - (OLD_CAMPAIGN_DAYS + 5) * 24 * 60 * 60 * 1000,
  ).toISOString();

  const campaigns: CampaignSummary[] = [
    makeCampaign({ id: "old", name: "Winter Sale", status: "ready", updated_at: oldDate }),
    makeCampaign({ id: "ready", name: "New Roast", status: "ready" }),
    makeCampaign({
      id: "draft",
      name: "Tea Bundle",
      status: "draft",
      section_count: 0,
      asset_count: 0,
    }),
    makeCampaign({ id: "err", name: "Broken Launch", status: "error" }),
  ];

  const plan = buildWeeklyPlan(campaigns, NOW);
  assert.deepEqual(
    plan.map((item) => item.kind),
    ["fix_error", "finish_draft", "post_ready", "review_old"],
  );
  assert.deepEqual(
    plan.map((item) => item.campaignId),
    ["err", "draft", "ready", "old"],
  );
});

test("classifyCampaignForWeek treats interrupted generating campaigns as fix_error and partial ready campaigns as finish_draft", () => {
  const generating = classifyCampaignForWeek(
    makeCampaign({ id: "g1", status: "generating" }),
    NOW,
  );
  assert.equal(generating?.kind, "fix_error");

  const partial = classifyCampaignForWeek(
    makeCampaign({ id: "p1", status: "ready", section_count: 4, total_sections: 6 }),
    NOW,
  );
  assert.equal(partial?.kind, "finish_draft");
  assert.ok(partial?.description.includes("2 missing channels"));
});

test("buildWeeklyPlan assigns every item a valid dayIndex within the 7-day window and formatted dayLabel", () => {
  const campaigns = Array.from({ length: 10 }, (_, idx) =>
    makeCampaign({
      id: `c-${idx}`,
      name: `Campaign ${idx}`,
      status: idx % 2 === 0 ? "ready" : "draft",
      section_count: idx % 2 === 0 ? 6 : 0,
    }),
  );

  const plan = buildWeeklyPlan(campaigns, NOW);
  assert.equal(plan.length, 10);
  for (const item of plan) {
    assert.ok(item.dayIndex >= 0);
    assert.ok(item.dayIndex < WEEKLY_PLAN_DAYS);
    assert.ok(item.dayLabel.includes(`Day ${item.dayIndex + 1}`));
  }
});
