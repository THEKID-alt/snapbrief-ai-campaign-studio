import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  campaignMemoryInsertSchema,
  formatCampaignMemoryForPrompt,
  MAX_CAMPAIGN_MEMORIES,
  selectMemoriesForCampaign,
} from "./memory-schema";

const memory = (
  id: string,
  brandName: string,
  content: string,
  status: "active" | "archived",
  updatedAt: string,
) => ({
  id,
  user_id: "11111111-1111-4111-8111-111111111111",
  brand_name: brandName,
  content,
  status,
  created_at: updatedAt,
  updated_at: updatedAt,
});

describe("campaignMemoryInsertSchema", () => {
  it("rejects a brand name longer than 120 characters", () => {
    const result = campaignMemoryInsertSchema.safeParse({
      user_id: "11111111-1111-4111-8111-111111111111",
      brand_name: "x".repeat(121),
      content: "ok",
    });
    assert.equal(result.success, false);
  });

  it("rejects content longer than 500 characters", () => {
    const result = campaignMemoryInsertSchema.safeParse({
      user_id: "11111111-1111-4111-8111-111111111111",
      brand_name: "Aurora",
      content: "x".repeat(501),
    });
    assert.equal(result.success, false);
  });

  it("trims and defaults to active", () => {
    const result = campaignMemoryInsertSchema.parse({
      user_id: "11111111-1111-4111-8111-111111111111",
      brand_name: "  Aurora  ",
      content: "  Keep it direct.  ",
    });
    assert.equal(result.brand_name, "Aurora");
    assert.equal(result.content, "Keep it direct.");
    assert.equal(result.status, "active");
  });
});

describe("selectMemoriesForCampaign", () => {
  const base = {
    campaignBrand: "Aurora",
    businessTwinName: null,
    brandKitName: null,
  };

  it("only includes active notes", () => {
    const memories = [
      memory(
        "11111111-1111-4111-8111-111111111111",
        "Aurora",
        "Active note",
        "active",
        "2026-01-02T00:00:00Z",
      ),
      memory(
        "22222222-2222-4222-8222-222222222222",
        "Aurora",
        "Archived note",
        "archived",
        "2026-01-03T00:00:00Z",
      ),
    ];
    const selected = selectMemoriesForCampaign(memories, base);
    assert.deepEqual(
      selected.map((item) => item.content),
      ["Active note"],
    );
  });

  it("matches brand names ignoring case and whitespace", () => {
    const memories = [
      memory(
        "11111111-1111-4111-8111-111111111111",
        "  aurora   botanicals ",
        "Note",
        "active",
        "2026-01-02T00:00:00Z",
      ),
    ];
    const selected = selectMemoriesForCampaign(memories, {
      ...base,
      campaignBrand: "AURORA   BOTANICALS",
    });
    assert.equal(selected.length, 1);
  });

  it("falls back to the Business Twin name when the campaign brand is blank", () => {
    const memories = [
      memory(
        "11111111-1111-4111-8111-111111111111",
        "Aurora",
        "Twin note",
        "active",
        "2026-01-02T00:00:00Z",
      ),
      memory(
        "22222222-2222-4222-8222-222222222222",
        "Globex",
        "Other note",
        "active",
        "2026-01-03T00:00:00Z",
      ),
    ];
    const selected = selectMemoriesForCampaign(memories, {
      campaignBrand: "",
      businessTwinName: "Aurora",
      brandKitName: "Globex",
    });
    assert.deepEqual(
      selected.map((item) => item.content),
      ["Twin note"],
    );
  });

  it("falls back to the Brand Kit name when no Business Twin exists", () => {
    const memories = [
      memory(
        "11111111-1111-4111-8111-111111111111",
        "Globex",
        "Kit note",
        "active",
        "2026-01-02T00:00:00Z",
      ),
    ];
    const selected = selectMemoriesForCampaign(memories, {
      campaignBrand: "",
      businessTwinName: "",
      brandKitName: "Globex",
    });
    assert.equal(selected.length, 1);
  });

  it("uses no notes when no brand can be determined", () => {
    const memories = [
      memory(
        "11111111-1111-4111-8111-111111111111",
        "Aurora",
        "Note",
        "active",
        "2026-01-02T00:00:00Z",
      ),
    ];
    assert.deepEqual(
      selectMemoriesForCampaign(memories, {
        campaignBrand: "",
        businessTwinName: "",
        brandKitName: "",
      }),
      [],
    );
  });

  it("caps at 15 newest notes", () => {
    const memories = Array.from({ length: 20 }, (_, index) =>
      memory(
        `33333333-3333-4333-8333-33333333${String(index).padStart(4, "0")}`,
        "Aurora",
        `Note ${index}`,
        "active",
        new Date(2026, 0, 1, 0, 0, index).toISOString(),
      ),
    );
    const selected = selectMemoriesForCampaign(memories, base);
    assert.equal(selected.length, MAX_CAMPAIGN_MEMORIES);
    assert.equal(selected[0]?.content, "Note 19");
    assert.equal(selected.at(-1)?.content, "Note 5");
  });
});

describe("formatCampaignMemoryForPrompt", () => {
  it("labels memories as user preferences that must not override brief or twin facts", () => {
    const formatted = formatCampaignMemoryForPrompt([
      memory(
        "11111111-1111-4111-8111-111111111111",
        "Aurora",
        "Keep it direct",
        "active",
        "2026-01-02T00:00:00Z",
      ),
    ]);
    assert.match(formatted, /Campaign memory/);
    assert.match(formatted, /user preferences/);
    assert.match(formatted, /must not override the campaign brief or verified Business Twin facts/);
    assert.match(formatted, /Aurora: Keep it direct/);
  });

  it("omits archived notes and caps formatted output", () => {
    const memories = [
      memory(
        "11111111-1111-4111-8111-111111111111",
        "Aurora",
        "Archived",
        "archived",
        "2026-02-01T00:00:00Z",
      ),
      ...Array.from({ length: 20 }, (_, index) =>
        memory(
          `44444444-4444-4444-8444-44444444${String(index).padStart(4, "0")}`,
          "Aurora",
          `Active ${index}`,
          "active",
          new Date(2026, 0, 2, 0, 0, index).toISOString(),
        ),
      ),
    ];
    const formatted = formatCampaignMemoryForPrompt(memories);
    assert.equal((formatted.match(/^- Aurora:/gm) ?? []).length, MAX_CAMPAIGN_MEMORIES);
    assert.doesNotMatch(formatted, /Archived/);
  });
});
