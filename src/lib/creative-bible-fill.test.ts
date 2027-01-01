/**
 * Tests for the pure Creative Bible fill helper. No network, no AI, no keys —
 * every value under test is fixture data built in memory.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { businessTwinSchema, type BusinessTwin } from "./business-twin-schema";
import { brandKitSchema, creativeBibleSchema, type BrandKit, type CreativeBible } from "./intelligence-schema";
import { fillCreativeBibleFromBrand } from "./creative-bible-fill";

const emptyBible = (): CreativeBible => creativeBibleSchema.parse({});

const kit = (overrides: Record<string, unknown> = {}): BrandKit =>
  brandKitSchema.parse({
    brandName: "Aurora Botanicals",
    description: "Sleep tea blends for restless evenings.",
    tone: "calm and warm",
    visualStyle: "Soft gradients, muted botanical tones",
    colors: ["#2E4B3C", "#F4E9D8"],
    typography: "Modern serif with generous leading",
    cta: "Rest better tonight",
    wordsToUse: ["calm", "ritual"],
    wordsToAvoid: ["melatonin-free", "medical claims"],
    ...overrides,
  });

const twin = (overrides: Record<string, unknown> = {}): BusinessTwin =>
  businessTwinSchema.parse({
    businessProfile: {
      businessName: "Aurora Botanicals",
      summary: "Small-batch sleep tea blends, roasted and packed weekly.",
      brandVoice: "warm, simple, honest",
      constraints: ["No health outcome promises"],
      evidenceStatus: "verified",
      ...(overrides["businessProfile"] as object | undefined),
    },
    positioning: {
      positioningStatement: "Calm rests without morning fog.",
      wordsToUse: ["evening", "wind-down"],
      wordsToAvoid: ["cure"],
      evidenceStatus: "verified",
      ...(overrides["positioning"] as object | undefined),
    },
  });

test("fills only empty fields from a matching Business Twin and Brand Kit", () => {
  const result = fillCreativeBibleFromBrand({
    bible: emptyBible(),
    brandKit: kit(),
    twin: twin(),
    campaignBrand: "Aurora Botanicals",
  });

  assert.equal(result.bible.tone, "warm, simple, honest"); // twin brand voice wins over kit tone
  assert.equal(result.bible.brandIdentity, "Calm rests without morning fog.");
  assert.equal(result.bible.productIdentity, "Small-batch sleep tea blends, roasted and packed weekly.");
  assert.equal(result.bible.visualStyle, "Soft gradients, muted botanical tones");
  assert.equal(result.bible.colorDirection, "#2E4B3C, #F4E9D8");
  assert.equal(result.bible.typographyPreference, "Modern serif with generous leading");
  assert.equal(result.bible.cta, "Rest better tonight");
  assert.deepEqual(result.bible.wordsToUse, ["evening", "wind-down", "calm", "ritual"]);
  assert.deepEqual(result.bible.wordsToAvoid, ["cure", "melatonin-free", "medical claims"]);

  // Fields with no saved source stay empty — never invented.
  assert.equal(result.bible.photographyStyle, "");
  assert.equal(result.bible.coreMessage, "");
  assert.equal(result.skippedSources.length, 0);
  assert.ok(result.filledFields.includes("Tone"));
  assert.ok(result.filledFields.includes("Words to avoid"));
});

test("never overwrites fields that already have a value", () => {
  const existing = creativeBibleSchema.parse({
    tone: "punchy",
    productIdentity: "The user's own product identity.",
    wordsToAvoid: ["chosen word"],
  });

  const result = fillCreativeBibleFromBrand({
    bible: existing,
    brandKit: kit(),
    twin: twin(),
    campaignBrand: "Aurora Botanicals",
  });

  assert.equal(result.bible.tone, "punchy");
  assert.equal(result.bible.productIdentity, "The user's own product identity.");
  assert.deepEqual(result.bible.wordsToAvoid, ["chosen word"]);
  // Other empty fields are still filled.
  assert.equal(result.bible.brandIdentity, "Calm rests without morning fog.");
  assert.equal(result.filledFields.includes("Tone"), false);
  assert.equal(result.filledFields.includes("Product identity"), false);
  assert.equal(result.filledFields.includes("Words to avoid"), false);
});

test("treats whitespace-only fields as empty and fills them", () => {
  const blank = creativeBibleSchema.parse({ tone: "   ", colorDirection: "" });
  const result = fillCreativeBibleFromBrand({
    bible: blank,
    brandKit: kit(),
    twin: null,
    campaignBrand: null,
  });
  assert.equal(result.bible.tone, "calm and warm"); // kit tone fallback when twin absent
  assert.equal(result.bible.colorDirection, "#2E4B3C, #F4E9D8");
});

test("falls back to the Brand Kit tone when the twin has no brand voice", () => {
  const result = fillCreativeBibleFromBrand({
    bible: emptyBible(),
    brandKit: kit(),
    twin: twin({ businessProfile: { brandVoice: "" } }),
    campaignBrand: "Aurora Botanicals",
  });
  assert.equal(result.bible.tone, "calm and warm");
});

test("excludes the Brand Kit when its brand differs and says why", () => {
  const result = fillCreativeBibleFromBrand({
    bible: emptyBible(),
    brandKit: kit({ brandName: "Other Brand Co" }), // differs from the campaign
    twin: twin(),                                   // "Aurora Botanicals" — matches, still usable
    campaignBrand: "Aurora Botanicals",
  });

  // Nothing from the excluded Brand Kit.
  assert.equal(result.bible.visualStyle, "");
  assert.equal(result.bible.colorDirection, "");
  assert.equal(result.bible.cta, "");
  assert.deepEqual(result.bible.wordsToUse, ["evening", "wind-down"]); // twin only

  // The twin (matching brand) still fills.
  assert.equal(result.bible.tone, "warm, simple, honest");

  assert.equal(result.skippedSources.length, 1);
  assert.match(result.skippedSources[0]!, /Brand Kit not used/);
  assert.ok(result.skippedSources[0]!.includes("Other Brand Co"));
  assert.ok(result.skippedSources[0]!.includes("Aurora Botanicals"));
});

test("excludes the Business Twin when its brand differs and says why", () => {
  const result = fillCreativeBibleFromBrand({
    bible: emptyBible(),
    brandKit: kit(),
    twin: twin({ businessProfile: { businessName: "Rival Teas" } }),
    campaignBrand: "Aurora Botanicals",
  });

  assert.equal(result.bible.tone, "calm and warm"); // kit tone instead
  assert.equal(result.bible.brandIdentity, ""); // twin positioning excluded
  assert.deepEqual(result.bible.wordsToUse, ["calm", "ritual"]); // kit only

  assert.equal(result.skippedSources.length, 1);
  assert.match(result.skippedSources[0]!, /Business Twin not used/);
  assert.ok(result.skippedSources[0]!.includes("Rival Teas"));
});

test("excludes both sources when both brands differ from the campaign", () => {
  const result = fillCreativeBibleFromBrand({
    bible: emptyBible(),
    brandKit: kit({ brandName: "Kit Brand" }),
    twin: twin({ businessProfile: { businessName: "Twin Brand" } }),
    campaignBrand: "Campaign Brand",
  });

  assert.equal(result.bible.tone, "");
  assert.equal(result.filledFields.length, 0);
  assert.equal(result.skippedSources.length, 2);
});

test("name-insensitive matching: cosmetic name differences still fill", () => {
  const result = fillCreativeBibleFromBrand({
    bible: emptyBible(),
    brandKit: kit({ brandName: "  aurora   botanicals " }),
    twin: twin({ businessProfile: { businessName: "AURORA BOTANICALS" } }),
    campaignBrand: "Aurora Botanicals",
  });
  assert.equal(result.skippedSources.length, 0);
  assert.equal(result.bible.tone, "warm, simple, honest");
  assert.equal(result.bible.visualStyle, "Soft gradients, muted botanical tones");
});

test("a blank campaign brand keeps using every saved source", () => {
  const result = fillCreativeBibleFromBrand({
    bible: emptyBible(),
    brandKit: kit(),
    twin: twin(),
    campaignBrand: null,
  });
  assert.equal(result.skippedSources.length, 0);
  assert.ok(result.filledFields.length > 0);
});

test("a nameless saved record is still used even when the campaign has a brand", () => {
  const result = fillCreativeBibleFromBrand({
    bible: emptyBible(),
    brandKit: kit({ brandName: "" }),
    twin: twin({ businessProfile: { businessName: "" } }),
    campaignBrand: "Campaign Brand",
  });
  assert.equal(result.skippedSources.length, 0);
  assert.equal(result.bible.tone, "warm, simple, honest");
});

test("missing sources fill nothing and skip nothing", () => {
  const result = fillCreativeBibleFromBrand({
    bible: emptyBible(),
    brandKit: null,
    twin: null,
    campaignBrand: "Any Brand",
  });
  assert.deepEqual(result.filledFields, []);
  assert.deepEqual(result.skippedSources, []);
  assert.deepEqual(result.bible, emptyBible());
});

test("merges words case-insensitively without duplicates", () => {
  const result = fillCreativeBibleFromBrand({
    bible: emptyBible(),
    brandKit: kit({ wordsToUse: ["Calm", "ritual"], wordsToAvoid: ["cure"] }),
    // The twin's positioning override replaces the base list entirely.
    twin: twin({
      positioning: { wordsToUse: ["calm", "evening"], wordsToAvoid: ["CURE", "cure"] },
    }),
    campaignBrand: "Aurora Botanicals",
  });
  // Twin list first, then kit entries; duplicates dedupe case-insensitively
  // while the first-seen spelling is preserved.
  assert.deepEqual(result.bible.wordsToUse, ["calm", "evening", "ritual"]);
  assert.deepEqual(result.bible.wordsToAvoid, ["CURE"]);
});

test("drops blank entries from merged lists", () => {
  // The Brand Kit schema allows blank list entries, so the helper must drop them.
  const result = fillCreativeBibleFromBrand({
    bible: emptyBible(),
    brandKit: kit({ wordsToUse: ["", "  ", "real word"] }),
    twin: null,
    campaignBrand: "Aurora Botanicals",
  });
  assert.deepEqual(result.bible.wordsToUse, ["real word"]);
});

test("returns a new object and does not mutate the input bible", () => {
  const bible = emptyBible();
  const result = fillCreativeBibleFromBrand({ bible, brandKit: kit(), twin: twin(), campaignBrand: null });
  assert.notEqual(result.bible, bible);
  assert.equal(bible.tone, "");
  assert.equal(bible.brandIdentity, "");
});