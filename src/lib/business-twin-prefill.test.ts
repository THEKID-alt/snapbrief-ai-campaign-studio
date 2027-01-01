import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { emptyBusinessTwin, sanitizeBusinessTwin } from "@/lib/business-twin-schema";
import { emptyBrief } from "@/lib/campaign-schema";
import {
  applyBusinessTwinPrefill,
  formatTwinPrefillNotice,
  getBusinessTwinCoreOffers,
  type TwinPrefillField,
} from "./business-twin-prefill";

function sampleTwin() {
  return sanitizeBusinessTwin({
    businessProfile: {
      businessName: "Aurora Botanicals",
      category: "Herbal tea",
      coreOffers: ["Aurora Sleep Tea", "Morning Matcha Blend"],
      evidenceStatus: "verified",
    },
    audienceProfile: {
      name: "Busy professionals",
      demographics: "Adults 25-45 struggling with sleep",
      evidenceStatus: "researched",
    },
  });
}

describe("Business Twin prefill for New campaign", () => {
  it("prefills only empty brandName, category, and targetAudience from a persisted Twin", () => {
    const brief = emptyBrief();
    const result = applyBusinessTwinPrefill({
      brief,
      twin: sampleTwin(),
      persisted: true,
    });

    assert.equal(result.brief.product.brandName, "Aurora Botanicals");
    assert.equal(result.brief.product.category, "Herbal tea");
    assert.equal(result.brief.product.targetAudience, "Adults 25-45 struggling with sleep");
    // Never auto-picks a product name from coreOffers.
    assert.equal(result.brief.product.name, "");
    assert.deepEqual(result.prefilledFields, ["brandName", "category", "targetAudience"]);
    assert.equal(
      formatTwinPrefillNotice(result.prefilledFields),
      "Prefilled from your saved Business Twin: Brand name, Category, Target audience.",
    );
  });

  it("does nothing when the Business Twin is not persisted", () => {
    const brief = emptyBrief();
    const result = applyBusinessTwinPrefill({
      brief,
      twin: sampleTwin(),
      persisted: false,
    });

    assert.equal(result.brief.product.brandName, "");
    assert.deepEqual(result.prefilledFields, []);
    assert.equal(formatTwinPrefillNotice(result.prefilledFields), null);
    assert.deepEqual(
      getBusinessTwinCoreOffers({
        campaignBrandName: "",
        twin: sampleTwin(),
        persisted: false,
      }),
      [],
    );
  });

  it("never overwrites user-typed, loaded draft, or Brand Kit prefilled fields", () => {
    const brief = emptyBrief();
    brief.product.brandName = "Aurora Botanicals";
    brief.product.targetAudience = "Brand Kit audience";

    const result = applyBusinessTwinPrefill({
      brief,
      twin: sampleTwin(),
      persisted: true,
    });

    assert.equal(result.brief.product.brandName, "Aurora Botanicals");
    assert.equal(result.brief.product.targetAudience, "Brand Kit audience");
    assert.equal(result.brief.product.category, "Herbal tea");
    assert.deepEqual(result.prefilledFields, ["category"]);
  });

  it("never re-fills fields the user already touched/cleared", () => {
    const brief = emptyBrief();
    const touched = new Set<TwinPrefillField>(["category"]);

    const result = applyBusinessTwinPrefill({
      brief,
      twin: sampleTwin(),
      persisted: true,
      touchedFields: touched,
    });

    assert.equal(result.brief.product.category, "");
    assert.deepEqual(result.prefilledFields, ["brandName", "targetAudience"]);
  });

  it("offers nothing from the Twin when the form brand name differs from the Twin", () => {
    const brief = emptyBrief();
    brief.product.brandName = "Different Brand";

    const result = applyBusinessTwinPrefill({
      brief,
      twin: sampleTwin(),
      persisted: true,
    });

    assert.equal(result.brief.product.category, "");
    assert.equal(result.brief.product.targetAudience, "");
    assert.deepEqual(result.prefilledFields, []);
    assert.deepEqual(
      getBusinessTwinCoreOffers({
        campaignBrandName: "Different Brand",
        twin: sampleTwin(),
        persisted: true,
      }),
      [],
    );
  });

  it("returns saved coreOffers as choices when Twin is persisted and brand matches", () => {
    assert.deepEqual(
      getBusinessTwinCoreOffers({
        campaignBrandName: "aurora botanicals",
        twin: sampleTwin(),
        persisted: true,
      }),
      ["Aurora Sleep Tea", "Morning Matcha Blend"],
    );
    assert.deepEqual(
      getBusinessTwinCoreOffers({
        campaignBrandName: "",
        twin: emptyBusinessTwin(),
        persisted: true,
      }),
      [],
    );
  });
});
