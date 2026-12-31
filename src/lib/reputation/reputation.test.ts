import { test } from "node:test";
import assert from "node:assert/strict";
import { assessReputation } from "./reputation";

test("assessReputation returns low urgency for empty text", () => {
  const result = assessReputation("");
  assert.equal(result.urgency, "low");
  assert.ok(result.reasons.includes("No text provided."));
  assert.deepEqual(result.checklist, []);
});

test("assessReputation returns low urgency for whitespace-only text", () => {
  const result = assessReputation("   ");
  assert.equal(result.urgency, "low");
  assert.ok(result.reasons.includes("No text provided."));
});

test("assessReputation detects high urgency keywords", () => {
  const result = assessReputation("This is a scam and I want a refund!");
  assert.equal(result.urgency, "critical");
  assert.ok(result.reasons.some((r) => r.includes("scam")));
  assert.ok(result.reasons.some((r) => r.includes("refund")));
});

test("assessReputation detects medium urgency keywords", () => {
  const result = assessReputation("I am disappointed with the broken product.");
  assert.equal(result.urgency, "medium");
  assert.ok(result.reasons.some((r) => r.includes("disappointed")));
  assert.ok(result.reasons.some((r) => r.includes("broken")));
});

test("assessReputation returns low urgency for informational text", () => {
  const result = assessReputation("I have a question about shipping.");
  assert.equal(result.urgency, "low");
  assert.ok(result.reasons.some((r) => r.includes("question")));
});

test("assessReputation returns checklist for non-empty text", () => {
  const result = assessReputation("Some complaint text.");
  assert.ok(result.checklist.length > 0);
  assert.ok(result.checklist.includes("Acknowledge the concern promptly and politely"));
});

test("assessReputation is case-insensitive", () => {
  const result = assessReputation("THIS IS A SCAM");
  assert.equal(result.urgency, "critical");
});

test("assessReputation handles high urgency from multiple keywords", () => {
  const result = assessReputation("Terrible service, worst experience, never again!");
  assert.equal(result.urgency, "critical");
  assert.ok(result.reasons.length >= 3);
});
