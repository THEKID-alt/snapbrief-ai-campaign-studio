import { test } from "node:test";
import assert from "node:assert/strict";
import {
  campaignNeedsAttention,
  isDraft,
  isRecentlyUpdated,
  suggestedAction,
  missingSectionCount,
  categorizeCampaigns,
  sortByUpdatedAt,
  RECENTLY_UPDATED_DAYS,
  type CampaignSummary,
} from "./command";

function campaign(overrides: Partial<CampaignSummary>): CampaignSummary {
  return {
    id: "00000000-0000-0000-0000-000000000000",
    name: "Demo",
    status: "ready",
    is_demo: false,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    generated_at: null,
    section_count: 6,
    total_sections: 6,
    asset_count: 6,
    product: {},
    ...overrides,
  };
}

const now = new Date("2026-01-10T12:00:00Z");

test("campaignNeedsAttention flags failed, generating and missing-section campaigns", () => {
  assert.ok(campaignNeedsAttention(campaign({ status: "error" })));
  assert.ok(campaignNeedsAttention(campaign({ status: "generating" })));
  assert.ok(campaignNeedsAttention(campaign({ section_count: 4, total_sections: 6 })));
  assert.ok(!campaignNeedsAttention(campaign({ status: "ready", section_count: 6 })));
  assert.ok(!campaignNeedsAttention(campaign({ status: "draft", section_count: 6 })));
});

test("isDraft flags draft campaigns", () => {
  assert.ok(isDraft(campaign({ status: "draft" })));
  assert.ok(!isDraft(campaign({ status: "ready" })));
});

test("isRecentlyUpdated uses a day window anchored at now", () => {
  const updatedYesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();
  const updated8DaysAgo = new Date(now.getTime() - 9 * 24 * 60 * 60 * 1000).toISOString();
  assert.ok(isRecentlyUpdated(campaign({ updated_at: updatedYesterday }), now));
  assert.ok(!isRecentlyUpdated(campaign({ updated_at: updated8DaysAgo }), now));
  assert.ok(isRecentlyUpdated(campaign({ updated_at: updated8DaysAgo }), now, 30));
});

test("missingSectionCount returns the gap between sections", () => {
  assert.equal(missingSectionCount(campaign({ section_count: 4, total_sections: 6 })), 2);
  assert.equal(missingSectionCount(campaign({ section_count: 6, total_sections: 6 })), 0);
  assert.equal(missingSectionCount(campaign({ section_count: 0, total_sections: 6 })), 6);
});

test("suggestedAction picks the highest priority action", () => {
  assert.deepEqual(suggestedAction(campaign({ status: "error" })), {
    label: "Retry generation",
    description: "The last generation failed. Regenerate the campaign.",
  });
  assert.deepEqual(suggestedAction(campaign({ status: "generating" })), {
    label: "Check generation status",
    description: "Generation is still in progress. Check back shortly.",
  });
  assert.deepEqual(suggestedAction(campaign({ status: "draft" })), {
    label: "Generate campaign content",
    description: "Create the campaign's content sections.",
  });
  assert.deepEqual(suggestedAction(campaign({ section_count: 4, total_sections: 6 })), {
    label: "Generate missing sections",
    description: "Add 2 missing channel(s).",
  });
  assert.deepEqual(suggestedAction(campaign({ status: "ready", section_count: 6 })), {
    label: "Review campaign",
    description: "Campaign is ready. Open it to review or export.",
  });
});

test("categorizeCampaigns splits campaigns into the three lenses", () => {
  const campaigns = [
    campaign({ id: "a", status: "error" }),
    campaign({ id: "b", status: "generating" }),
    campaign({ id: "c", status: "ready", section_count: 5 }),
    campaign({ id: "d", status: "draft" }),
    campaign({ id: "e", status: "ready", section_count: 6, updated_at: "2026-01-09T00:00:00Z" }),
  ];
  const { needsAttention, drafts, recentlyUpdated } = categorizeCampaigns(campaigns, now);
  assert.deepEqual(
    needsAttention.map((c) => c.id),
    ["a", "b", "c"],
  );
  assert.deepEqual(
    drafts.map((c) => c.id),
    ["d"],
  );
  assert.deepEqual(
    recentlyUpdated.map((c) => c.id),
    ["e"],
  );
});

test("sortByUpdatedAt returns newest first without mutating input", () => {
  const campaigns = [
    campaign({ id: "a", updated_at: "2026-01-01T00:00:00Z" }),
    campaign({ id: "b", updated_at: "2026-01-05T00:00:00Z" }),
    campaign({ id: "c", updated_at: "2026-01-03T00:00:00Z" }),
  ];
  const sorted = sortByUpdatedAt(campaigns);
  assert.deepEqual(
    sorted.map((c) => c.id),
    ["b", "c", "a"],
  );
  assert.deepEqual(
    campaigns.map((c) => c.id),
    ["a", "b", "c"],
  );
});

test("RECENTLY_UPDATED_DAYS defaults to seven", () => {
  assert.equal(RECENTLY_UPDATED_DAYS, 7);
});
