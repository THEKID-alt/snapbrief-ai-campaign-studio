/**
 * Tests for the AI context building and Business Twin integration.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  formatBusinessTwinForPrompt,
  sanitizeBusinessTwin,
  emptyBusinessTwin,
  isGroundedStatus,
} from "../business-twin-schema";
import { EVIDENCE_STATUSES } from "../business-twin-schema";

test("formatBusinessTwinForPrompt separates verified from unverified content", () => {
  const twin = emptyBusinessTwin();

  // Add verified business profile
  twin.businessProfile.businessName = "Test Company";
  twin.businessProfile.summary = "We make great products.";
  twin.businessProfile.evidenceStatus = "verified";

  // Add unverified audience profile
  twin.audienceProfile.demographics = "Young professionals";
  twin.audienceProfile.evidenceStatus = "hypothesis";

  // Add verified positioning
  twin.positioning.usp = "Best quality";
  twin.positioning.evidenceStatus = "researched";

  // Add unverified competitor
  twin.competitors.push({
    id: "comp1",
    name: "Competitor A",
    website: "",
    positioning: "Cheap alternative",
    messaging: "Low cost",
    pricing: "$5",
    strengths: [],
    weaknesses: [],
    evidenceStatus: "hypothesis",
    sourceIds: [],
    sourceNote: "",
  });

  // Add unverified market insight
  twin.marketInsights.push({
    id: "insight1",
    category: "opportunity",
    title: "Growing market",
    detail: "Market is growing 20% YoY",
    evidenceStatus: "ai_assumption",
    sourceIds: [],
    sourceNote: "",
  });

  // Add evidence source
  twin.evidenceSources.push({
    id: "src1",
    title: "Customer survey",
    sourceType: "customer_interview",
    url: "",
    summary: "Survey of 100 customers",
    excerpt: "80% prefer quality over price",
    verifiedAt: "2024-01-15",
    evidenceStatus: "researched",
  });

  const formatted = formatBusinessTwinForPrompt(twin);

  // Should have verified section
  assert.ok(formatted.includes("Verified & Researched Facts"));
  assert.ok(formatted.includes("Test Company"));
  assert.ok(formatted.includes("Best quality"));

  // Should have unverified section
  assert.ok(formatted.includes("Unverified Hypotheses & AI Assumptions"));
  assert.ok(formatted.includes("Young professionals"));
  assert.ok(formatted.includes("Competitor A"));
  assert.ok(formatted.includes("Growing market"));

  // Should have evidence sources
  assert.ok(formatted.includes("Stored Evidence & Sources"));
  assert.ok(formatted.includes("Customer survey"));
});

test("formatBusinessTwinForPrompt handles empty twin", () => {
  const twin = emptyBusinessTwin();
  const formatted = formatBusinessTwinForPrompt(twin);
  assert.equal(formatted, "");
});

test("formatBusinessTwinForPrompt handles null/undefined", () => {
  assert.equal(formatBusinessTwinForPrompt(null), "");
  assert.equal(formatBusinessTwinForPrompt(undefined), "");
});

test("isGroundedStatus correctly identifies grounded statuses", () => {
  assert.equal(isGroundedStatus("verified"), true);
  assert.equal(isGroundedStatus("researched"), true);
  assert.equal(isGroundedStatus("hypothesis"), false);
  assert.equal(isGroundedStatus("ai_assumption"), false);
});

test("sanitizeBusinessTwin removes dangling sourceIds", () => {
  const twin = emptyBusinessTwin();
  twin.evidenceSources.push({
    id: "src1",
    title: "Valid source",
    sourceType: "owner_verified",
    url: "",
    summary: "",
    excerpt: "",
    verifiedAt: "",
    evidenceStatus: "verified",
  });
  twin.competitors.push({
    id: "comp1",
    name: "Competitor",
    website: "",
    positioning: "",
    messaging: "",
    pricing: "",
    strengths: [],
    weaknesses: [],
    evidenceStatus: "verified",
    sourceIds: ["src1", "src2"], // src2 doesn't exist
    sourceNote: "",
  });

  const sanitized = sanitizeBusinessTwin(twin);
  assert.ok(sanitized.competitors.length > 0);
  // Non-null assertion is safe here because we just checked length > 0
  assert.deepEqual(sanitized.competitors[0]!.sourceIds, ["src1"]);
});

test("Business Twin evidence statuses are complete", () => {
  assert.deepEqual(EVIDENCE_STATUSES, ["verified", "researched", "hypothesis", "ai_assumption"]);
});

test("sanitizeBusinessTwin validates and cleans input", () => {
  // Should not throw on valid input
  const twin = emptyBusinessTwin();
  twin.businessProfile.businessName = "Test";
  twin.businessProfile.evidenceStatus = "verified";
  const sanitized = sanitizeBusinessTwin(twin);
  assert.equal(sanitized.businessProfile.businessName, "Test");
});
