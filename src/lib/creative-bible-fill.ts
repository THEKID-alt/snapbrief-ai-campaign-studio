/**
 * Pure "Fill from my brand details" helper for the Creative Bible.
 *
 * Copies saved brand details (Business Twin + Brand Kit) into EMPTY Creative
 * Bible fields only. No AI call, nothing invented: every value comes verbatim
 * from a saved record, and fields with no saved source (photography style,
 * core message) are left empty.
 *
 * Brand matching follows src/lib/brand-match.ts: if the campaign's brand
 * differs from a saved record's brand, nothing is filled from that record and
 * the caller is told why. A blank campaign brand, or a saved record without a
 * name, keeps using that record.
 */

import { selectBrandContext } from "./brand-match";
import type { BusinessTwin } from "./business-twin-schema";
import type { BrandKit, CreativeBible } from "./intelligence-schema";

/** Creative Bible fields that hold free text. */
type TextKey =
  | "productIdentity"
  | "brandIdentity"
  | "visualStyle"
  | "colorDirection"
  | "photographyStyle"
  | "typographyPreference"
  | "tone"
  | "coreMessage"
  | "cta";

export type CreativeBibleFillInput = {
  /** Current (possibly partially filled) Creative Bible — the fields to fill. */
  bible: CreativeBible;
  /** Saved Brand Kit from getBrandKit(), or null when unavailable. */
  brandKit: BrandKit | null;
  /** Saved Business Twin from getBusinessTwin(), or null when unavailable. */
  twin: BusinessTwin | null;
  /** The campaign's brand name (campaign.product.brandName), if any. */
  campaignBrand: string | null;
};

export type CreativeBibleFillResult = {
  /** A copy of the input bible with only previously empty fields filled. */
  bible: CreativeBible;
  /** UI labels of the fields that were filled. */
  filledFields: string[];
  /** Human-readable reasons for any source that was not used. */
  skippedSources: string[];
};

function isBlank(value: string): boolean {
  return !value.trim();
}

function firstNonBlank(...values: Array<string | null | undefined>): string {
  for (const value of values) {
    if (value && value.trim()) return value.trim();
  }
  return "";
}

/** Merge saved lists, dropping blanks and case-insensitive duplicates. */
function joinUnique(...lists: Array<string[] | null | undefined>): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const list of lists) {
    for (const item of list ?? []) {
      const value = item.trim();
      if (!value) continue;
      const key = value.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(value);
    }
  }
  return out;
}

export function fillCreativeBibleFromBrand(
  input: CreativeBibleFillInput,
): CreativeBibleFillResult {
  const filled: CreativeBible = { ...input.bible };
  const filledFields: string[] = [];
  const skippedSources: string[] = [];

  // Brand-match gate: a differing campaign brand excludes that source entirely.
  const selection = selectBrandContext({
    campaignBrand: input.campaignBrand,
    brandKitName: input.brandKit?.brandName ?? null,
    businessTwinName: input.twin?.businessProfile.businessName ?? null,
  });

  const kit = selection.includeBrandKit ? input.brandKit : null;
  const twin = selection.includeBusinessTwin ? input.twin : null;

  if (selection.excludedBrandKit && input.brandKit) {
    skippedSources.push(
      `Brand Kit not used: its brand "${input.brandKit.brandName}" does not match this campaign's brand "${input.campaignBrand ?? ""}".`,
    );
  }
  if (selection.excludedBusinessTwin && input.twin) {
    skippedSources.push(
      `Business Twin not used: its brand "${input.twin.businessProfile.businessName}" does not match this campaign's brand "${input.campaignBrand ?? ""}".`,
    );
  }

  const fillText = (key: TextKey, label: string, value: string) => {
    if (!isBlank(filled[key]) || isBlank(value)) return;
    filled[key] = value;
    filledFields.push(label);
  };

  // Twin brand voice is the workspace-level truth; the Brand Kit tone is the
  // fallback. Both are saved values — nothing is written here.
  fillText("tone", "Tone", firstNonBlank(twin?.businessProfile.brandVoice, kit?.tone));
  fillText(
    "brandIdentity",
    "Brand identity",
    firstNonBlank(twin?.positioning.positioningStatement),
  );
  fillText(
    "productIdentity",
    "Product identity",
    firstNonBlank(twin?.businessProfile.summary, kit?.description),
  );
  fillText("visualStyle", "Visual style", firstNonBlank(kit?.visualStyle));
  fillText("colorDirection", "Colour direction", firstNonBlank(kit?.colors.join(", ")));
  fillText("typographyPreference", "Typography preference", firstNonBlank(kit?.typography));
  fillText("cta", "Call to action", firstNonBlank(kit?.cta));

  // List fields are filled only when empty, merging both saved sources.
  if (filled.wordsToUse.length === 0) {
    const words = joinUnique(twin?.positioning.wordsToUse, kit?.wordsToUse);
    if (words.length > 0) {
      filled.wordsToUse = words;
      filledFields.push("Words to use");
    }
  }
  if (filled.wordsToAvoid.length === 0) {
    const words = joinUnique(twin?.positioning.wordsToAvoid, kit?.wordsToAvoid);
    if (words.length > 0) {
      filled.wordsToAvoid = words;
      filledFields.push("Words to avoid");
    }
  }

  // photographyStyle and coreMessage have no saved brand source and stay
  // empty — the helper never invents content for them.

  return { bible: filled, filledFields, skippedSources };
}