import { describe, expect, it } from "vitest";
import { campaignBriefSchema, emptyBrief, SECTION_TYPES } from "./campaign-schema";
import { briefContext, singleAssetPrompt } from "./ai/prompts.server";
import {
  CAMPAIGN_CHANNELS,
  CHANNEL_DISTRIBUTION_ADAPTERS,
  WHATSAPP_BUSINESS_ADAPTER,
  countSectionAssets,
} from "./channels/registry";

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

describe("core campaign-generation flow", () => {
  it("persists brandName and sellingPoint while staying tolerant of legacy briefs without brandName", () => {
    const withBrand = campaignBriefSchema.parse(validBrief);
    expect(withBrand.product.brandName).toBe("Aurora Botanicals");
    expect(withBrand.product.sellingPoint).toBe("Zero melatonin grogginess");
    expect(briefContext(withBrand)).toContain("Brand name: Aurora Botanicals");

    const { brandName: _omitted, ...legacyProduct } = validBrief.product;
    const legacy = campaignBriefSchema.parse({ ...validBrief, product: legacyProduct });
    expect(legacy.product.brandName).toBe("");

    const seeded = emptyBrief({ brandName: "Aurora Botanicals", brandTone: "Warm" });
    expect(seeded.product.brandName).toBe("Aurora Botanicals");
  });

  it("builds a coherent single-asset regeneration prompt with strategy and sibling context", () => {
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

    expect(prompt).toContain("Instagram");
    expect(prompt).toContain("Aurora Botanicals");
    expect(prompt).toContain("Calm rest without morning fog");
    expect(prompt).toContain("Workday recovery");
  });

  it("tracks channel asset counts and keeps WhatsApp Business as an unconfigured planned adapter boundary", () => {
    expect(CAMPAIGN_CHANNELS.map((c) => c.id)).toEqual([...SECTION_TYPES]);
    expect(countSectionAssets("ads", { variations: [{}, {}, {}] })).toBe(3);
    expect(countSectionAssets("social", { posts: [{}, {}, {}, {}] })).toBe(4);
    expect(countSectionAssets("video", { scenes: [{}, {}] })).toBe(2);
    expect(countSectionAssets("email", { subject: "Hi" })).toBeNull();

    expect(CHANNEL_DISTRIBUTION_ADAPTERS).toContain(WHATSAPP_BUSINESS_ADAPTER);
    expect(WHATSAPP_BUSINESS_ADAPTER.status).toBe("planned");
    expect(WHATSAPP_BUSINESS_ADAPTER.configured).toBe(false);
    expect(
      WHATSAPP_BUSINESS_ADAPTER.formatPreview({
        campaignId: "c1",
        headline: "Rest better tonight",
        body: "Try Aurora Sleep Tea with zero melatonin.",
        cta: "Shop now",
      }),
    ).toBe("Rest better tonight\n\nTry Aurora Sleep Tea with zero melatonin.\n\nShop now");
  });
});
