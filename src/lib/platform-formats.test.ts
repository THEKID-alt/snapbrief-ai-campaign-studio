import { test } from "node:test";
import assert from "node:assert/strict";
import {
  PLATFORMS,
  PLATFORM_BRIEFS,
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
