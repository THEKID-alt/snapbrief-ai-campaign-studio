import { test } from "node:test";
import assert from "node:assert/strict";
import {
  campaignBriefSchema,
  emptyBrief,
  SECTION_TYPES,
  sectionSchemas,
  type CampaignRecord,
} from "./campaign-schema";
import { demoSection } from "./ai/demo.server";
import { campaignToMarkdown, sectionToMarkdown, slugify } from "./export";

const brief = {
  ...emptyBrief(),
  name: "QA tea launch",
  product: {
    ...emptyBrief().product,
    name: "QA Tea",
    description: "Caffeine-free tea made for a relaxing evening routine.",
    benefits: "A calming evening ritual",
    targetAudience: "Busy adults",
  },
  objective: { primary: "Product launch", custom: "" },
  style: { preset: "Minimal", custom: "" },
};

test("campaign wizard rejects missing required brief values", () => {
  assert.equal(campaignBriefSchema.safeParse(emptyBrief()).success, false);
  assert.equal(campaignBriefSchema.safeParse(brief).success, true);
});

test("demo mode provides valid editable content for all six core sections", () => {
  assert.equal(SECTION_TYPES.length, 6);
  for (const type of SECTION_TYPES) {
    const content = demoSection(type, brief);
    assert.equal(sectionSchemas[type].safeParse(content).success, true, type);
    assert.ok(sectionToMarkdown(type, content).length > 20);
  }
});

test("demo campaign exports retain demo labeling", () => {
  const campaign: CampaignRecord = {
    ...brief,
    id: "qa",
    status: "ready",
    is_demo: true,
    generated_at: null,
    created_at: "",
    updated_at: "",
  };
  const markdown = campaignToMarkdown(
    campaign,
    SECTION_TYPES.map((type) => ({
      section_type: type,
      content: demoSection(type, brief),
      is_demo: true,
    })),
  );
  assert.ok(markdown.includes("DEMO DATA"));
  assert.ok(markdown.includes("QA tea launch"));
  assert.equal(slugify("QA tea launch"), "qa-tea-launch");
});
