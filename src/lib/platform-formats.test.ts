import { test } from "node:test";
import assert from "node:assert/strict";
import {
  consistencyCheckSchema,
  healthSchema,
  normalizePlatformAdaptation,
  PLATFORMS,
  PLATFORM_BRIEFS,
  PLATFORM_SUPPORTS_HASHTAGS,
  platformIdSchema,
  platformAdaptationSchema,
} from "./platform-schema";

const required = [
  "instagram",
  "instagram_stories",
  "tiktok",
  "youtube_shorts",
  "facebook",
  "linkedin",
  "landing",
  "email",
];

test("platform registry includes exactly the eight required formats", () => {
  assert.deepEqual([...PLATFORMS], required);
});

for (const platform of required) {
  test(`${platform} is accepted for platform requests and persisted adaptations`, () => {
    assert.equal(platformIdSchema.parse(platform), platform);
    assert.equal(platformAdaptationSchema.parse({ platform }).platform, platform);
  });
}

test("unsupported platform formats cannot be persisted or requested", () => {
  assert.equal(platformIdSchema.safeParse("twitter").success, false);
  assert.equal(platformAdaptationSchema.safeParse({ platform: "twitter" }).success, false);
});

test("required formats have distinct native copy and composition briefs", () => {
  assert.equal(new Set(Object.values(PLATFORM_BRIEFS)).size, 8);
  assert.match(PLATFORM_BRIEFS.instagram, /first line/);
  assert.match(PLATFORM_BRIEFS.instagram_stories, /3-5 frames/);
  assert.match(PLATFORM_BRIEFS.tiktok, /beat-by-beat/);
  assert.match(PLATFORM_BRIEFS.youtube_shorts, /loop-friendly/);
  assert.match(PLATFORM_BRIEFS.facebook, /Conversational feed post/);
  assert.match(PLATFORM_BRIEFS.linkedin, /Professional, credibility-led/);
  assert.match(PLATFORM_BRIEFS.landing, /3 benefit blocks/);
  assert.match(PLATFORM_BRIEFS.email, /subject line, preview text/);
});

test("normalizePlatformAdaptation enforces non-empty body and hashtag rules", () => {
  assert.throws(
    () => normalizePlatformAdaptation({ platform: "instagram", body: "   " }),
    /Add body copy for Instagram feed/,
  );

  const ig = normalizePlatformAdaptation({
    platform: "instagram",
    format: "  Carousel  ",
    tone: " Warm ",
    headline: " Launch day ",
    body: " Real product benefit ",
    cta: " Shop now ",
    hashtags: ["coffee", "#coffee", "##Morning", "  "],
    notes: " Shortened for feed ",
  });
  assert.equal(ig.format, "Carousel");
  assert.equal(ig.tone, "Warm");
  assert.equal(ig.body, "Real product benefit");
  assert.deepEqual(ig.hashtags, ["#coffee", "#Morning"]);

  for (const noTagPlatform of ["email", "landing"] as const) {
    assert.equal(PLATFORM_SUPPORTS_HASHTAGS[noTagPlatform], false);
    const cleaned = normalizePlatformAdaptation({
      platform: noTagPlatform,
      body: "Clear offer copy",
      hashtags: ["#shouldBeStripped", "promo"],
    });
    assert.deepEqual(cleaned.hashtags, []);
  }
});

test("health and consistency schemas preserve dimensionNotes and default safely for legacy records", () => {
  const health = healthSchema.parse({
    score: 82,
    summary: "Strong brand fit.",
    dimensionNotes: { clarity: "Headline names the product and audience directly." },
  });
  assert.equal(
    health.dimensionNotes["clarity"],
    "Headline names the product and audience directly.",
  );

  const legacyHealth = healthSchema.parse({ score: 75 });
  assert.deepEqual(legacyHealth.dimensionNotes, {});

  const consistency = consistencyCheckSchema.parse({
    score: 88,
    dimensionNotes: { productTruth: "Pricing and guarantee match across IG and Email." },
  });
  assert.equal(
    consistency.dimensionNotes["productTruth"],
    "Pricing and guarantee match across IG and Email.",
  );

  const legacyConsistency = consistencyCheckSchema.parse({ score: 80 });
  assert.deepEqual(legacyConsistency.dimensionNotes, {});
});
