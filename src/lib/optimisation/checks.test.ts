import { test } from "node:test";
import assert from "node:assert/strict";
import { runCampaignChecks } from "./checks";

test("runCampaignChecks flags missing sections", () => {
  const checks = runCampaignChecks([]);
  assert.ok(checks.some((c) => c.id === "missing-social" && c.severity === "error"));
  assert.ok(checks.some((c) => c.id === "missing-ads"));
  assert.ok(checks.some((c) => c.id === "missing-email"));
  assert.ok(checks.some((c) => c.id === "missing-video"));
  assert.ok(checks.some((c) => c.id === "missing-landing"));
  assert.ok(checks.some((c) => c.id === "missing-strategy"));
});

test("runCampaignChecks flags missing call to action", () => {
  const sections = [
    { id: "1", campaign_id: "c", section_type: "ads" as const, content: { variations: [{ headline: "H", primaryText: "P", description: "", cta: "" }] }, is_demo: false, updated_at: "" },
    { id: "2", campaign_id: "c", section_type: "email" as const, content: { subject: "S", previewText: "", body: "B", cta: "" }, is_demo: false, updated_at: "" },
    { id: "3", campaign_id: "c", section_type: "video" as const, content: { duration: "15s", hook: "h", visualDescription: "v", scenes: [{ timecode: "0:00", visual: "a", camera: "b", onScreenText: "c", voiceover: "d" }], musicDirection: "m", finalCta: "" }, is_demo: false, updated_at: "" },
    { id: "4", campaign_id: "c", section_type: "social" as const, content: { posts: [{ platform: "X", hook: "h", content: "c", hashtags: "", notes: "" }] }, is_demo: false, updated_at: "" },
    { id: "5", campaign_id: "c", section_type: "strategy" as const, content: { concept: "x", audienceSummary: "y", coreMessage: "z", usp: "u", positioning: "p", angle: "a" }, is_demo: false, updated_at: "" },
    { id: "6", campaign_id: "c", section_type: "landing" as const, content: { heroHeadline: "h", heroSubheading: "s", heroCta: "", problem: "p", benefits: ["b"], features: [{ title: "t", description: "d" }], socialProofPlaceholder: "sp", faq: [{ question: "q", answer: "a" }], finalCta: "" }, is_demo: false, updated_at: "" },
  ];
  const checks = runCampaignChecks(sections);
  assert.ok(checks.some((c) => c.id === "cta-ads-0"));
  assert.ok(checks.some((c) => c.id === "cta-email"));
  assert.ok(checks.some((c) => c.id === "cta-video"));
  assert.ok(checks.some((c) => c.id === "cta-landing-hero"));
  assert.ok(checks.some((c) => c.id === "cta-landing-final"));
});

test("runCampaignChecks flags text too long for platform", () => {
  const sections = [
    { id: "1", campaign_id: "c", section_type: "social" as const, content: { posts: [{ platform: "Twitter", hook: "h", content: "x".repeat(300), hashtags: "", notes: "" }] }, is_demo: false, updated_at: "" },
    { id: "2", campaign_id: "c", section_type: "ads" as const, content: { variations: [{ headline: "H", primaryText: "x".repeat(130), description: "", cta: "Go" }] }, is_demo: false, updated_at: "" },
  ];
  const checks = runCampaignChecks(sections);
  assert.ok(checks.some((c) => c.id === "length-social-0"));
  assert.ok(checks.some((c) => c.id === "length-ads-0"));
});

test("runCampaignChecks flags repeated copy", () => {
  const sections = [
    { id: "1", campaign_id: "c", section_type: "ads" as const, content: { variations: [{ headline: "Same", primaryText: "P1", description: "", cta: "Go" }, { headline: "Same", primaryText: "P2", description: "", cta: "Go" }] }, is_demo: false, updated_at: "" },
    { id: "2", campaign_id: "c", section_type: "social" as const, content: { posts: [{ platform: "X", hook: "h", content: "dup", hashtags: "", notes: "" }, { platform: "X", hook: "h", content: "dup", hashtags: "", notes: "" }] }, is_demo: false, updated_at: "" },
  ];
  const checks = runCampaignChecks(sections);
  assert.ok(checks.some((c) => c.id.startsWith("repeat-ad-headline")));
  assert.ok(checks.some((c) => c.id.startsWith("repeat-social")));
});

test("runCampaignChecks returns empty array when no issues", () => {
  const sections = [
    { id: "1", campaign_id: "c", section_type: "ads" as const, content: { variations: [{ headline: "H1", primaryText: "P", description: "", cta: "Go" }] }, is_demo: false, updated_at: "" },
    { id: "2", campaign_id: "c", section_type: "social" as const, content: { posts: [{ platform: "X", hook: "h", content: "c", hashtags: "", notes: "" }] }, is_demo: false, updated_at: "" },
    { id: "3", campaign_id: "c", section_type: "email" as const, content: { subject: "S", previewText: "", body: "B", cta: "C" }, is_demo: false, updated_at: "" },
    { id: "4", campaign_id: "c", section_type: "video" as const, content: { duration: "15s", hook: "h", visualDescription: "v", scenes: [{ timecode: "0:00", visual: "a", camera: "b", onScreenText: "c", voiceover: "d" }], musicDirection: "m", finalCta: "C" }, is_demo: false, updated_at: "" },
    { id: "5", campaign_id: "c", section_type: "strategy" as const, content: { concept: "x", audienceSummary: "y", coreMessage: "z", usp: "u", positioning: "p", angle: "a" }, is_demo: false, updated_at: "" },
    { id: "6", campaign_id: "c", section_type: "landing" as const, content: { heroHeadline: "h", heroSubheading: "s", heroCta: "C", problem: "p", benefits: ["b"], features: [{ title: "t", description: "d" }], socialProofPlaceholder: "sp", faq: [{ question: "q", answer: "a" }], finalCta: "C" }, is_demo: false, updated_at: "" },
  ];
  const checks = runCampaignChecks(sections);
  assert.equal(checks.length, 0);
});
