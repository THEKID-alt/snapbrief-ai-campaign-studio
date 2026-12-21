/**
 * Tests for the demo mode generator.
 * Verifies demo content is valid, clearly labelled, and separated from real AI output.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { demoSection, DEMO_TAG } from "./demo.server";
import {
  SECTION_TYPES,
  sectionSchemas,
  campaignBriefSchema,
  type CampaignBrief,
} from "../campaign-schema";

const testBrief: CampaignBrief = {
  name: "Demo Campaign",
  product: {
    name: "Demo Product",
    brandName: "Demo Brand",
    description: "A demo product for testing.",
    category: "Demo",
    price: "$99",
    benefits: "Saves time\nReduces errors\nImproves quality",
    features: "Feature A\nFeature B\nFeature C",
    targetAudience: "Test users",
    brandTone: "Friendly",
    sellingPoint: "Unique demo selling point",
    cta: "Try demo",
  },
  objective: { primary: "Product launch", custom: "" },
  audience: {
    ageRange: "20-40",
    location: "Global",
    interests: "Testing",
    painPoints: "Manual work",
    desiredOutcome: "Automation",
  },
  style: { preset: "Premium", custom: "" },
};

test("demoSection produces valid content for all six section types", () => {
  for (const type of SECTION_TYPES) {
    const content = demoSection(type, testBrief);
    const parsed = sectionSchemas[type].safeParse(content);
    assert.equal(
      parsed.success,
      true,
      `demoSection ${type} failed validation: ${parsed.error?.message}`,
    );
  }
});

test("demo content includes DEMO_TAG label in all sections", () => {
  for (const type of SECTION_TYPES) {
    const content = demoSection(type, testBrief);
    const str = JSON.stringify(content);
    assert.ok(str.includes("DEMO DATA"), `${type} demo content should include DEMO_TAG`);
  }
});

test("demo strategy has all required fields with substantial content", () => {
  const content = demoSection("strategy", testBrief);
  assert.ok(content.concept.length > 20);
  assert.ok(content.audienceSummary.length > 10);
  assert.ok(content.coreMessage.length > 10);
  assert.ok(content.usp.length > 5);
  assert.ok(content.positioning.length > 10);
  assert.ok(content.angle.length > 10);
});

test("demo ads has exactly 3 variations with all fields", () => {
  const content = demoSection("ads", testBrief);
  assert.equal(content.variations.length, 3);
  for (const v of content.variations) {
    assert.ok(v.headline.length > 5);
    assert.ok(v.primaryText.length > 10);
    assert.ok(v.description.length > 0);
    assert.ok(v.cta.length > 2);
  }
});

test("demo social has 4 platform-native posts", () => {
  const content = demoSection("social", testBrief);
  assert.equal(content.posts.length, 4);
  const platforms = content.posts.map((p) => p.platform).sort();
  assert.deepEqual(platforms, ["Facebook", "Instagram", "LinkedIn", "TikTok"]);
  for (const p of content.posts) {
    assert.ok(p.content.length > 10);
    assert.ok(p.notes.length > 0); // Should have format/visual guidance
  }
});

test("demo email has subject, preview, body, cta", () => {
  const content = demoSection("email", testBrief);
  assert.ok(content.subject.length > 5);
  assert.ok(content.previewText.length > 5);
  assert.ok(content.body.length > 20);
  assert.ok(content.cta.length > 2);
});

test("demo video has scenes and storyboard structure", () => {
  const content = demoSection("video", testBrief);
  assert.ok(content.scenes.length >= 4);
  assert.ok(content.duration.length > 0);
  assert.ok(content.hook.length > 5);
  assert.ok(content.visualDescription.length > 10);
  assert.ok(content.musicDirection.length > 10);
  assert.ok(content.finalCta.length > 2);
  for (const scene of content.scenes) {
    assert.ok(scene.timecode);
    assert.ok(scene.visual);
    assert.ok(scene.camera);
    assert.ok(scene.onScreenText);
    assert.ok(scene.voiceover);
  }
});

test("demo landing has hero, benefits, features, FAQ, placeholder", () => {
  const content = demoSection("landing", testBrief);
  assert.ok(content.heroHeadline.length > 5);
  assert.ok(content.heroSubheading.length > 10);
  assert.ok(content.heroCta.length > 2);
  assert.ok(content.problem.length > 10);
  assert.ok(content.benefits.length >= 3);
  assert.ok(content.features.length >= 3);
  for (const f of content.features) {
    assert.ok(f.title.length > 0);
    assert.ok(f.description.length > 5);
  }
  assert.ok(content.socialProofPlaceholder.includes("PLACEHOLDER"));
  assert.ok(content.faq.length >= 3);
  for (const q of content.faq) {
    assert.ok(q.question.length > 5);
    assert.ok(q.answer.length > 5);
  }
  assert.ok(content.finalCta.length > 5);
});

test("demo content uses brief data, not hardcoded values", () => {
  const content = demoSection("strategy", testBrief);
  assert.ok(content.concept.includes("Demo Product"));
  assert.ok(content.coreMessage.includes("Demo Product"));
  assert.ok(content.usp.includes("Unique demo selling point"));

  const ads = demoSection("ads", testBrief);
  assert.ok(ads.variations.length > 0);
  // Non-null assertion is safe because we just checked length > 0
  assert.ok(ads.variations[0]!.headline.includes("Demo Product"));

  const social = demoSection("social", testBrief);
  assert.ok(social.posts.length > 0);
  // Non-null assertion is safe because we just checked length > 0
  assert.ok(social.posts[0]!.content.includes("Demo Product"));

  const email = demoSection("email", testBrief);
  assert.ok(email.subject.includes("Demo Product"));
});

test("DEMO_TAG constant is present and descriptive", () => {
  assert.ok(DEMO_TAG.includes("DEMO DATA"));
  assert.ok(DEMO_TAG.includes("not generated by a live AI model"));
});
