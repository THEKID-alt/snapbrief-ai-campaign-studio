import { test } from "node:test";
import assert from "node:assert/strict";
import { campaignBriefSchema, emptyBrief, SECTION_TYPES } from "./campaign-schema";
import { briefContext, singleAssetPrompt, SYSTEM_PROMPT } from "./ai/prompts.server";
import {
  CAMPAIGN_CHANNELS,
  CHANNEL_DISTRIBUTION_ADAPTERS,
  WHATSAPP_BUSINESS_ADAPTER,
  countSectionAssets,
  formatPartialGenerationError,
  getAssetSaveState,
  getMissingSections,
  matchesCampaignStatusFilter,
  summarizeCampaignAssets,
} from "./channels/registry";
import { generateMissingSections } from "./ai/generator.server";
import {
  adVariationToMarkdown,
  campaignToMarkdown,
  socialPostToMarkdown,
  videoSceneToMarkdown,
} from "./export";

const validBrief = {
  name: "Aurora Launch",
  product: {
    name: "Aurora Sleep Tea",
    brandName: "Aurora Botanicals",
    description: "Organic chamomile and tart cherry evening infusion crafted for deeper rest.",
    category: "Beverages",
    price: "$28",
    benefits: "Fall asleep calmly without melatonin grogginess",
    features: "USDA organic, caffeine-free, 30 pyramid sachets",
    targetAudience: "Busy professionals aged 28-45 who struggle to unwind",
    brandTone: "Warm",
    sellingPoint: "Zero melatonin grogginess",
    cta: "Try Aurora tonight",
  },
  objective: { primary: "Product launch", custom: "" },
  audience: {
    ageRange: "28-45",
    location: "US",
    interests: "Wellness",
    painPoints: "Restless nights",
    desiredOutcome: "Wake up refreshed",
  },
  style: { preset: "Minimal", custom: "" },
};

test("persists brandName and sellingPoint while staying tolerant of legacy briefs without brandName", () => {
  const withBrand = campaignBriefSchema.parse(validBrief);
  assert.equal(withBrand.product.brandName, "Aurora Botanicals");
  assert.equal(withBrand.product.sellingPoint, "Zero melatonin grogginess");
  assert.ok(briefContext(withBrand).includes("Brand name: Aurora Botanicals"));

  const { brandName: _omitted, ...legacyProduct } = validBrief.product;
  const legacy = campaignBriefSchema.parse({ ...validBrief, product: legacyProduct });
  assert.equal(legacy.product.brandName, "");

  const seeded = emptyBrief({ brandName: "Aurora Botanicals", brandTone: "Warm" });
  assert.equal(seeded.product.brandName, "Aurora Botanicals");
});

test("builds a coherent single-asset regeneration prompt with strategy and sibling context", () => {
  const brief = campaignBriefSchema.parse(validBrief);
  const prompt = singleAssetPrompt({
    sectionType: "social",
    brief,
    currentAsset: {
      platform: "Instagram",
      hook: "Old hook",
      content: "Old body",
      hashtags: "#sleep",
      notes: "Carousel",
    },
    siblingAssets: [
      {
        platform: "LinkedIn",
        hook: "Workday recovery",
        content: "Better sleep improves focus.",
        hashtags: "#wellness",
        notes: "Text post",
      },
    ],
    strategyContext: { coreMessage: "Calm rest without morning fog" },
  });

  assert.ok(prompt.includes("Instagram"));
  assert.ok(prompt.includes("Aurora Botanicals"));
  assert.ok(prompt.includes("Calm rest without morning fog"));
  assert.ok(prompt.includes("Workday recovery"));
});

test("tracks channel asset counts and keeps WhatsApp Business as an unconfigured planned adapter boundary", () => {
  assert.deepEqual(
    CAMPAIGN_CHANNELS.map((c) => c.id),
    [...SECTION_TYPES],
  );
  assert.equal(countSectionAssets("ads", { variations: [{}, {}, {}] }), 3);
  assert.equal(countSectionAssets("social", { posts: [{}, {}, {}, {}] }), 4);
  assert.equal(countSectionAssets("video", { scenes: [{}, {}] }), 2);
  assert.equal(countSectionAssets("email", { subject: "Hi" }), null);

  assert.ok(CHANNEL_DISTRIBUTION_ADAPTERS.includes(WHATSAPP_BUSINESS_ADAPTER));
  assert.equal(WHATSAPP_BUSINESS_ADAPTER.status, "planned");
  assert.equal(WHATSAPP_BUSINESS_ADAPTER.configured, false);
  assert.equal(
    WHATSAPP_BUSINESS_ADAPTER.formatPreview({
      campaignId: "c1",
      headline: "Rest better tonight",
      body: "Try Aurora Sleep Tea with zero melatonin.",
      cta: "Shop now",
    }),
    "Rest better tonight\n\nTry Aurora Sleep Tea with zero melatonin.\n\nShop now",
  );
});

test("system prompt keeps user-provided business data as the source of truth without fabricating facts", () => {
  assert.ok(SYSTEM_PROMPT.includes("single source of truth"));
  assert.ok(SYSTEM_PROMPT.includes("Never fabricate unprovided business facts"));
});

test("formats individual assets and campaign export with brand details", () => {
  const adMd = adVariationToMarkdown(
    {
      headline: "Sleep calmly",
      primaryText: "Zero melatonin.",
      description: "Organic tea",
      cta: "Shop",
    },
    0,
  );
  assert.ok(adMd.includes("### Variation 1"));
  assert.ok(adMd.includes("**Headline:** Sleep calmly"));

  const postMd = socialPostToMarkdown({
    platform: "Instagram",
    hook: "Wind down",
    content: "Brew a cup.",
    hashtags: "#sleep",
    notes: "Reel",
  });
  assert.ok(postMd.includes("### Instagram"));
  assert.ok(postMd.includes("**Hook:** Wind down"));

  const sceneMd = videoSceneToMarkdown(
    {
      timecode: "0:00-0:03",
      visual: "Pouring tea",
      camera: "Close-up",
      onScreenText: "Rest easy",
      voiceover: "Unwind.",
    },
    0,
  );
  assert.ok(sceneMd.includes("**0:00-0:03**"));
  assert.ok(sceneMd.includes("Voiceover: Unwind."));

  const brief = campaignBriefSchema.parse(validBrief);
  const exported = campaignToMarkdown(
    {
      id: "00000000-0000-0000-0000-000000000001",
      name: brief.name,
      status: "ready",
      product: brief.product,
      objective: brief.objective,
      audience: brief.audience,
      style: brief.style,
      is_demo: false,
      generated_at: "2026-11-29T00:00:00Z",
      created_at: "2026-11-29T00:00:00Z",
      updated_at: "2026-11-29T00:00:00Z",
    },
    [],
  );
  assert.ok(exported.includes("Brand: Aurora Botanicals"));
});

test("detects missing campaign sections in generation order and summarizes channel asset totals", () => {
  assert.deepEqual(getMissingSections(["ads", "email"]), [
    "strategy",
    "social",
    "video",
    "landing",
  ]);
  assert.deepEqual(getMissingSections([...SECTION_TYPES]), []);

  const summary = summarizeCampaignAssets([
    { section_type: "strategy", content: { concept: "Rest" } },
    { section_type: "ads", content: { variations: [{}, {}, {}] } },
    { section_type: "social", content: { posts: [{}, {}] } },
    { section_type: "email", content: { subject: "Hello" } },
  ]);
  assert.deepEqual(summary, {
    generatedChannels: 4,
    totalChannels: 6,
    totalAssets: 7,
  });
});

test("generateMissingSections returns immediately without calling a provider when nothing is missing", async () => {
  const brief = campaignBriefSchema.parse(validBrief);
  const result = await generateMissingSections([], brief);
  assert.deepEqual(result.sections, []);
  assert.equal(result.isDemo, false);
});

test("detects per-asset save state for saved, edited, and newly added items", () => {
  const saved = [
    { headline: "A", primaryText: "Body A", description: "Desc A", cta: "Shop" },
    { headline: "B", primaryText: "Body B", description: "Desc B", cta: "Learn" },
  ];
  assert.equal(getAssetSaveState(saved[0], saved, 0), "saved");
  assert.equal(getAssetSaveState({ ...saved[0], headline: "Edited" }, saved, 0), "dirty");
  assert.equal(getAssetSaveState(saved[1], saved, 1), "saved");
  assert.equal(
    getAssetSaveState({ headline: "New", primaryText: "", description: "", cta: "" }, saved, 2),
    "new",
  );
});

test("groups interrupted generating campaigns under the dashboard Needs attention filter", () => {
  assert.equal(matchesCampaignStatusFilter("generating", "error"), true);
  assert.equal(matchesCampaignStatusFilter("error", "error"), true);
  assert.equal(matchesCampaignStatusFilter("ready", "error"), false);
  assert.equal(matchesCampaignStatusFilter("draft", "draft"), true);
  assert.equal(matchesCampaignStatusFilter("generating", "all"), true);
});

test("formats actionable partial-generation error messages naming failed channels", () => {
  const partial = formatPartialGenerationError(5, 6, [
    { sectionType: "video", message: "Provider rate limit" },
  ]);
  assert.ok(partial.includes("Saved 5 of 6 channels"));
  assert.ok(partial.includes("Video"));
  assert.ok(partial.includes("Generate missing assets"));

  const noneSaved = formatPartialGenerationError(0, 2, [
    { sectionType: "email", message: "Timeout" },
    { sectionType: "landing", message: "Timeout" },
  ]);
  assert.ok(noneSaved.includes("Email, Landing Page"));
  assert.ok(noneSaved.includes("Timeout"));
});
