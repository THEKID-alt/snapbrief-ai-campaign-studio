import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  brandNamesMatch,
  normalizeBrandName,
  selectBrandContext,
  shouldIncludeBrandKit,
  shouldIncludeBusinessTwin,
} from "./brand-match";

describe("normalizeBrandName", () => {
  it("trims, collapses whitespace, and lower-cases", () => {
    assert.equal(normalizeBrandName("  Aurora\t  Botanicals\n "), "aurora botanicals");
  });

  it("treats missing names as blank", () => {
    assert.equal(normalizeBrandName(null), "");
    assert.equal(normalizeBrandName(undefined), "");
  });
});

describe("brandNamesMatch", () => {
  it("matches names ignoring case and extra whitespace", () => {
    assert.equal(brandNamesMatch("Aurora  Botanicals", "aurora botanicals"), true);
  });

  it("does not match different names", () => {
    assert.equal(brandNamesMatch("Aurora", "Globex"), false);
  });
});

describe("shouldIncludeBrandKit", () => {
  it("includes a matching brand kit", () => {
    assert.equal(shouldIncludeBrandKit("Aurora Botanicals", "aurora   botanicals"), true);
  });

  it("includes the brand kit when the campaign brand is blank", () => {
    assert.equal(shouldIncludeBrandKit("", "Globex"), true);
  });

  it("includes the brand kit when it has no name", () => {
    assert.equal(shouldIncludeBrandKit("Aurora", ""), true);
  });

  it("excludes a brand kit for a different brand", () => {
    assert.equal(shouldIncludeBrandKit("Aurora", "Globex"), false);
  });
});

describe("shouldIncludeBusinessTwin", () => {
  it("includes a twin whose business name matches the campaign brand", () => {
    assert.equal(shouldIncludeBusinessTwin("Aurora Botanicals", "AURORA BOTANICALS"), true);
  });

  it("includes the twin when the campaign brand is blank", () => {
    assert.equal(shouldIncludeBusinessTwin("", "Globex"), true);
  });

  it("includes the twin when it has no business name", () => {
    assert.equal(shouldIncludeBusinessTwin("Aurora", ""), true);
  });

  it("excludes a twin for a different brand", () => {
    assert.equal(shouldIncludeBusinessTwin("Aurora", "Globex"), false);
  });
});

describe("selectBrandContext", () => {
  it("includes both records when the campaign brand matches both", () => {
    assert.deepEqual(
      selectBrandContext({
        campaignBrand: "Aurora",
        brandKitName: " aurora ",
        businessTwinName: "AURORA",
      }),
      {
        includeBrandKit: true,
        includeBusinessTwin: true,
        excludedBrandKit: false,
        excludedBusinessTwin: false,
      },
    );
  });

  it("excludes both records when the campaign brand differs from both", () => {
    assert.deepEqual(
      selectBrandContext({
        campaignBrand: "Aurora",
        brandKitName: "Globex",
        businessTwinName: "Globex",
      }),
      {
        includeBrandKit: false,
        includeBusinessTwin: false,
        excludedBrandKit: true,
        excludedBusinessTwin: true,
      },
    );
  });

  it("excludes only the record whose name differs", () => {
    assert.deepEqual(
      selectBrandContext({
        campaignBrand: "Aurora",
        brandKitName: "Aurora",
        businessTwinName: "Globex",
      }),
      {
        includeBrandKit: true,
        includeBusinessTwin: false,
        excludedBrandKit: false,
        excludedBusinessTwin: true,
      },
    );
  });

  it("includes records without names even when the campaign brand differs", () => {
    assert.deepEqual(
      selectBrandContext({ campaignBrand: "Aurora", brandKitName: "", businessTwinName: "" }),
      {
        includeBrandKit: true,
        includeBusinessTwin: true,
        excludedBrandKit: false,
        excludedBusinessTwin: false,
      },
    );
  });
});
