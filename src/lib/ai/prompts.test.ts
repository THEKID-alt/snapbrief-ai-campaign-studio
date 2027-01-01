/**
 * Tests for the tightened generation instructions in prompts.server.ts.
 * Pure prompt-construction tests — no AI calls, no keys, no network.
 *
 * The rules under test come from browser-test findings on a coffee
 * subscription campaign (brand voice "warm, simple, honest"):
 * - unsupported superlative ("best beans")
 * - overpromise for a modest product ("never leave the house again")
 * - inaccurate hashtag (#WFM instead of #WFH)
 * - the same line repeated across strategy, ads, social and email
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { SECTION_TYPES, type CampaignBrief } from "../campaign-schema";
import { SYSTEM_PROMPT, sectionPrompt, singleAssetPrompt } from "./prompts.server";

const coffeeBrief: CampaignBrief = {
  name: "Roast Club",
  product: {
    name: "Roast Club coffee box",
    brandName: "Roast Club",
    description:
      "A monthly subscription box of freshly roasted specialty coffee from rotating single origins.",
    category: "Coffee subscription",
    price: "$25/month",
    benefits: "Freshly roasted beans delivered monthly.\nTasting notes included.",
    features: "Single-origin rotation\nRoasted to order",
    targetAudience: "Home brewers who value freshness",
    brandTone: "warm, simple, honest",
    sellingPoint: "Roasted to order and shipped within two days",
    cta: "Subscribe",
  },
  objective: { primary: "Subscriptions", custom: "" },
  audience: {
    ageRange: "25-45",
    location: "US",
    interests: "coffee, brewing",
    painPoints: "Stale supermarket coffee",
    desiredOutcome: "Better morning coffee",
  },
  style: { preset: "Warm", custom: "" },
};

test("SYSTEM_PROMPT keeps the truthfulness rules and forbids unsupported superlatives, comparisons and promises", () => {
  assert.ok(SYSTEM_PROMPT.includes("single source of truth"));
  assert.ok(SYSTEM_PROMPT.includes("Never fabricate unprovided business facts"));
  assert.match(SYSTEM_PROMPT, /no superlatives \("best", "greatest", "#1"\)/i);
  assert.match(SYSTEM_PROMPT, /no competitor comparisons/i);
  assert.match(SYSTEM_PROMPT, /no outcome promises/i);
  assert.match(SYSTEM_PROMPT, /unless the brief states them/i);
});

test("SYSTEM_PROMPT requires accurate hashtags with the #WFH example", () => {
  assert.match(SYSTEM_PROMPT, /accurate, real hashtags and abbreviations/i);
  assert.ok(SYSTEM_PROMPT.includes("#WFH"));
  assert.ok(SYSTEM_PROMPT.includes("never #WFM"));
});

test("SYSTEM_PROMPT requires varied hooks and no repeated lines", () => {
  assert.match(SYSTEM_PROMPT, /vary hooks and openings between assets/i);
  assert.match(SYSTEM_PROMPT, /never repeat the same line across the campaign/i);
});

test("sectionPrompt includes the copy quality rules for every section type", () => {
  for (const section of SECTION_TYPES) {
    const prompt = sectionPrompt(section, coffeeBrief);
    assert.ok(prompt.includes("Copy quality rules"), `${section} missing the rules block`);
    assert.match(prompt, /No superlatives/i);
    assert.match(prompt, /monthly subscription box/i);
    assert.match(prompt, /instead of overpromising/i);
    assert.ok(prompt.includes("#WFH"), `${section} missing the hashtag rule`);
    assert.match(prompt, /no two assets in this section may share a line/i);
    assert.match(prompt, /Never copy sentences or distinctive phrases from the strategy/i);
  }
});

test("sectionPrompt passes the strategy through but demands rephrasing, not copying", () => {
  const prompt = sectionPrompt("ads", coffeeBrief, { coreMessage: "No trip to the shop" });
  assert.ok(prompt.includes("No trip to the shop"));
  assert.ok(prompt.includes("rephrase its message in your own words"));
  assert.ok(prompt.includes("do not copy its sentences"));
});

test("social shape demands a distinct hook per post and accurate hashtags", () => {
  const prompt = sectionPrompt("social", coffeeBrief);
  assert.ok(prompt.includes("its own distinct hook and opening"));
  assert.ok(prompt.includes("no two posts may share a line"));
  assert.ok(prompt.includes("hashtags must be accurate and real"));
});

test("ads shape demands distinct headlines and opening lines per variation", () => {
  const prompt = sectionPrompt("ads", coffeeBrief);
  assert.ok(prompt.includes("each with its own headline and opening line"));
  assert.ok(prompt.includes("no two variations may share phrasing"));
});

test("singleAssetPrompt demands a hook and opening that differ from current and sibling assets", () => {
  const prompt = singleAssetPrompt({
    sectionType: "social",
    brief: coffeeBrief,
    currentAsset: {
      platform: "Instagram",
      hook: "Old hook",
      content: "No trip to the shop.",
      hashtags: "#coffee",
      notes: "Carousel",
    },
    siblingAssets: [
      {
        platform: "TikTok",
        hook: "Sibling hook",
        content: "Morning coffee ritual.",
        hashtags: "#wfh",
        notes: "Text post",
      },
    ],
    strategyContext: { coreMessage: "Fresh coffee, roasted to order" },
  });

  assert.ok(prompt.includes("must differ from the current asset and every sibling asset"));
  assert.ok(prompt.includes("never reuse their exact phrasing"));
  assert.ok(prompt.includes("never repeat a line used elsewhere in the campaign"));
  assert.ok(prompt.includes("Copy quality rules"));
  assert.ok(prompt.includes("#WFH"));
  // Existing context is still passed through.
  assert.ok(prompt.includes("Old hook"));
  assert.ok(prompt.includes("Sibling hook"));
  assert.ok(prompt.includes("Fresh coffee, roasted to order"));
  assert.ok(prompt.includes("rephrase its message in your own words"));
});

test("singleAssetPrompt for ads keeps the variation rules without platform context", () => {
  const prompt = singleAssetPrompt({
    sectionType: "ads",
    brief: coffeeBrief,
    currentAsset: {
      headline: "Old headline",
      primaryText: "old body",
      description: "old desc",
      cta: "Subscribe",
    },
    siblingAssets: [],
  });
  assert.ok(prompt.includes("one fresh paid ad variation"));
  assert.ok(prompt.includes("must differ from the current asset and every sibling asset"));
  assert.ok(prompt.includes("Copy quality rules"));
  assert.ok(!prompt.includes("Keep the platform set to"));
});