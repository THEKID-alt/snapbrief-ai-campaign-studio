import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  emptyBusinessTwin,
  formatBusinessTwinForPrompt,
  hasAnyBusinessTwinContent,
  prefillBusinessTwinFromProfile,
  sanitizeBusinessTwin,
  summarizeBusinessTwinEvidence,
} from "./business-twin-schema";

describe("Business Twin schema, evidence separation, and prompt context", () => {
  it("defaults cleanly on empty input without marking any empty section verified", () => {
    const twin = emptyBusinessTwin();
    assert.equal(twin.businessProfile.evidenceStatus, "hypothesis");
    assert.equal(twin.audienceProfile.evidenceStatus, "hypothesis");
    assert.equal(twin.positioning.evidenceStatus, "hypothesis");
    assert.equal(hasAnyBusinessTwinContent(twin), false);
    assert.equal(formatBusinessTwinForPrompt(twin), "");
    const summary = summarizeBusinessTwinEvidence(twin);
    assert.equal(summary.sectionsCompleted, 0);
    assert.equal(summary.totalTracked, 0);
  });

  it("strips dangling sourceIds when an evidence source is removed", () => {
    const clean = sanitizeBusinessTwin({
      evidenceSources: [
        {
          id: "src_1",
          title: "Q3 Customer Interviews",
          sourceType: "customer_interview",
          evidenceStatus: "verified",
        },
      ],
      competitors: [
        {
          id: "comp_1",
          name: "RivalCo",
          evidenceStatus: "researched",
          sourceIds: ["src_1", "src_deleted"],
        },
      ],
      marketInsights: [
        {
          id: "ins_1",
          category: "customer_pain",
          title: "Onboarding takes too long",
          evidenceStatus: "verified",
          sourceIds: ["src_1", "src_missing"],
        },
      ],
    });

    assert.deepEqual(clean.competitors[0]?.sourceIds, ["src_1"]);
    assert.deepEqual(clean.marketInsights[0]?.sourceIds, ["src_1"]);
  });

  it("rejects empty competitor names, empty insight titles, and invalid evidence statuses", () => {
    assert.throws(() =>
      sanitizeBusinessTwin({
        competitors: [{ id: "c1", name: "   ", evidenceStatus: "hypothesis" }],
      }),
    );
    assert.throws(() =>
      sanitizeBusinessTwin({
        marketInsights: [{ id: "i1", title: "", evidenceStatus: "verified" }],
      }),
    );
    assert.throws(() =>
      sanitizeBusinessTwin({
        businessProfile: { businessName: "Acme", evidenceStatus: "fabricated_fact" },
      }),
    );
  });

  it("separates verified/researched facts from hypotheses and AI assumptions in summaries and prompts", () => {
    const twin = sanitizeBusinessTwin({
      businessProfile: {
        businessName: "Northwind Roasters",
        summary: "Small-batch subscription coffee roasted weekly.",
        proofPoints: ["Roasted within 24 hours of shipping"],
        evidenceStatus: "verified",
      },
      audienceProfile: {
        name: "Remote product designers",
        problems: ["Stale grocery beans"],
        evidenceStatus: "ai_assumption",
      },
      positioning: {
        usp: "48-hour roast-to-door guarantee",
        evidenceStatus: "researched",
      },
      competitors: [
        {
          id: "comp_1",
          name: "BeanBox",
          pricing: "$24/mo",
          evidenceStatus: "researched",
          sourceIds: ["src_pricing"],
        },
        {
          id: "comp_2",
          name: "Local Roaster Guess",
          evidenceStatus: "hypothesis",
        },
      ],
      marketInsights: [
        {
          id: "ins_1",
          category: "objection",
          title: "Worried about subscription lock-in",
          evidenceStatus: "verified",
          sourceIds: ["src_pricing"],
        },
      ],
      evidenceSources: [
        {
          id: "src_pricing",
          title: "Competitor pricing page check",
          sourceType: "public_url",
          url: "https://example.com/pricing",
          evidenceStatus: "researched",
        },
      ],
    });

    const summary = summarizeBusinessTwinEvidence(twin);
    assert.equal(summary.verified, 2);
    assert.equal(summary.researched, 2);
    assert.equal(summary.hypothesis, 1);
    assert.equal(summary.aiAssumption, 1);
    assert.equal(summary.groundedTotal, 4);
    assert.equal(summary.unverifiedTotal, 2);
    assert.equal(summary.sectionsCompleted, 6);
    assert.equal(summary.evidenceSourcesCount, 1);

    const promptText = formatBusinessTwinForPrompt(twin);
    const verifiedLine = promptText
      .split("\n")
      .find((line) => line.startsWith("Business Twin — Verified & Researched Facts"));
    const unverifiedLine = promptText
      .split("\n")
      .find((line) => line.startsWith("Business Twin — Unverified Hypotheses & AI Assumptions"));

    assert.ok(verifiedLine, "verified facts line should exist");
    assert.ok(unverifiedLine, "unverified hypotheses line should exist");
    assert.ok(verifiedLine.includes("Northwind Roasters"));
    assert.ok(verifiedLine.includes("BeanBox"));
    assert.ok(!verifiedLine.includes("Remote product designers"));
    assert.ok(!verifiedLine.includes("Local Roaster Guess"));
    assert.ok(unverifiedLine.includes("Remote product designers"));
    assert.ok(unverifiedLine.includes("Local Roaster Guess"));
    assert.ok(promptText.includes("Competitor pricing page check"));
  });

  it("prefills initial draft from existing profile and brand kit without marking audience verified", () => {
    const prefilled = prefillBusinessTwinFromProfile({
      brand_name: "SnapBrief",
      brand_description: "AI campaign studio",
      brand_website: "https://snapbrief.app",
      default_brand_tone: "Direct and clear",
      default_target_audience: "Small businesses",
      brand_kit: {
        wordsToUse: ["evidence-led"],
        wordsToAvoid: ["revolutionary"],
      },
    });

    assert.equal(prefilled.businessProfile.businessName, "SnapBrief");
    assert.equal(prefilled.businessProfile.website, "https://snapbrief.app");
    assert.equal(prefilled.businessProfile.evidenceStatus, "verified");
    assert.equal(prefilled.audienceProfile.demographics, "Small businesses");
    assert.equal(prefilled.audienceProfile.evidenceStatus, "hypothesis");
    assert.deepEqual(prefilled.positioning.wordsToUse, ["evidence-led"]);
    assert.deepEqual(prefilled.positioning.wordsToAvoid, ["revolutionary"]);
    assert.equal(hasAnyBusinessTwinContent(prefilled), true);
  });

  it("does not mark an empty profile prefill as verified or prefilled", () => {
    const fromNull = prefillBusinessTwinFromProfile(null);
    assert.equal(fromNull.businessProfile.evidenceStatus, "hypothesis");
    assert.equal(hasAnyBusinessTwinContent(fromNull), false);

    const fromBlank = prefillBusinessTwinFromProfile({
      brand_name: "   ",
      brand_description: "",
      brand_website: null,
      default_brand_tone: "",
      default_target_audience: "",
      brand_kit: {},
    });
    assert.equal(fromBlank.businessProfile.evidenceStatus, "hypothesis");
    assert.equal(hasAnyBusinessTwinContent(fromBlank), false);
  });

  it("preserves already-saved verified status on existing records", () => {
    const saved = sanitizeBusinessTwin({
      businessProfile: {
        businessName: "Existing Co",
        evidenceStatus: "verified",
      },
    });
    assert.equal(saved.businessProfile.evidenceStatus, "verified");
    assert.equal(hasAnyBusinessTwinContent(saved), true);
  });
});
