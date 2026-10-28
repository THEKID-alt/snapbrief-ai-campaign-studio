import { test } from "node:test";
import assert from "node:assert/strict";
import { PLAN_TEXT_FIELDS, planTextFieldSchema } from "./production-schema";

test("plan 'Make it better' accepts exactly the 13 editable text fields", () => {
  assert.deepEqual(
    [...PLAN_TEXT_FIELDS],
    [
      "concept",
      "hook",
      "script",
      "cameraDirection",
      "lighting",
      "pacing",
      "transitions",
      "productPlacement",
      "onScreenText",
      "voiceoverDirection",
      "musicDirection",
      "soundDesign",
      "finalCta",
    ],
  );
});

test("plan 'Make it better' rejects non-text or unknown field keys", () => {
  for (const bad of ["storyboard", "shotList", "durationSeconds", "user_id", ""]) {
    assert.equal(planTextFieldSchema.safeParse(bad).success, false, bad);
  }
});
