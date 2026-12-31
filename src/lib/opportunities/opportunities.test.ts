import { test } from "node:test";
import assert from "node:assert/strict";
import {
  detectOpportunities,
  hasOpportunities,
  groupByPriority,
  STALE_DAYS,
  type Opportunity,
} from "./opportunities";
import { type CampaignSummary } from "@/lib/command/command";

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

test("detectOpportunities flags failed, stuck and draft campaigns", () => {
  const opps = detectOpportunities(
    [
      campaign({ id: "a", status: "error" }),
      campaign({ id: "b", status: "generating" }),
      campaign({ id: "c", status: "draft" }),
    ],
    now,
  );
  const kinds = opps.map((o) => o.kind);
  assert.ok(kinds.includes("failed_generation"));
  assert.ok(kinds.includes("stuck_generation"));
  assert.ok(kinds.includes("draft_unfinished"));
});

test("detectOpportunities flags missing channels for non-draft campaigns", () => {
  const opps = detectOpportunities(
    [campaign({ id: "a", section_count: 4, total_sections: 6 })],
    now,
  );
  assert.equal(opps.length, 1);
  assert.equal(opps[0]!.kind, "missing_channels");
  assert.equal(opps[0]!.description, "Add 2 missing channel(s) to this campaign.");
});

test("drafts with missing sections only get the draft opportunity", () => {
  const opps = detectOpportunities(
    [campaign({ id: "a", status: "draft", section_count: 0, total_sections: 6 })],
    now,
  );
  assert.equal(opps.length, 1);
  assert.equal(opps[0]!.kind, "draft_unfinished");
});

test("detectOpportunities flags stale ready campaigns", () => {
  const staleDate = new Date(now.getTime() - 20 * 24 * 60 * 60 * 1000).toISOString();
  const opps = detectOpportunities(
    [campaign({ id: "a", status: "ready", updated_at: staleDate })],
    now,
  );
  assert.equal(opps.length, 1);
  assert.equal(opps[0]!.kind, "stale_campaign");
});

test("detectOpportunities does not flag recently updated ready campaigns", () => {
  const freshDate = new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000).toISOString();
  const opps = detectOpportunities(
    [campaign({ id: "a", status: "ready", updated_at: freshDate })],
    now,
  );
  assert.equal(opps.length, 0);
});

test("detectOpportunities sorts by priority then name", () => {
  const opps = detectOpportunities(
    [
      campaign({ id: "a", name: "Zeta", status: "draft" }),
      campaign({ id: "b", name: "Alpha", status: "error" }),
    ],
    now,
  );
  assert.equal(opps[0]!.priority, "high");
  assert.equal(opps[1]!.priority, "medium");
});

test("hasOpportunities and groupByPriority work", () => {
  const opps = detectOpportunities([campaign({ id: "a", status: "error" })], now);
  assert.ok(hasOpportunities(opps));
  const grouped = groupByPriority(opps);
  assert.equal(grouped.high.length, 1);
  assert.equal(grouped.medium.length, 0);
  assert.equal(grouped.low.length, 0);
  assert.ok(!hasOpportunities([]));
});

test("STALE_DAYS defaults to fourteen", () => {
  assert.equal(STALE_DAYS, 14);
});
