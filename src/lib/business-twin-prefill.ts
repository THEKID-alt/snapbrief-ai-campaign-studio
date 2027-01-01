import { shouldIncludeBusinessTwin } from "@/lib/brand-match";
import type { BusinessTwin } from "@/lib/business-twin-schema";
import type { CampaignBrief } from "@/lib/campaign-schema";

export type TwinPrefillField = "brandName" | "category" | "targetAudience";

export const TWIN_PREFILL_FIELD_LABELS: Record<TwinPrefillField, string> = {
  brandName: "Brand name",
  category: "Category",
  targetAudience: "Target audience",
};

export type BusinessTwinPrefillResult = {
  brief: CampaignBrief;
  prefilledFields: TwinPrefillField[];
};

/**
 * Prefills only empty brandName, category, and targetAudience fields from a
 * saved Business Twin. Never overwrites existing values, touched fields, or
 * offers anything when the form's brand name differs from the Twin's.
 */
export function applyBusinessTwinPrefill(input: {
  brief: CampaignBrief;
  twin: BusinessTwin | null | undefined;
  persisted: boolean;
  touchedFields?: ReadonlySet<TwinPrefillField>;
}): BusinessTwinPrefillResult {
  const { brief, twin, persisted, touchedFields } = input;
  if (!persisted || !twin) {
    return { brief, prefilledFields: [] };
  }

  if (!shouldIncludeBusinessTwin(brief.product.brandName, twin.businessProfile.businessName)) {
    return { brief, prefilledFields: [] };
  }

  const nextProduct = { ...brief.product };
  const prefilledFields: TwinPrefillField[] = [];

  const twinBrand = twin.businessProfile.businessName.trim();
  if (!nextProduct.brandName.trim() && !touchedFields?.has("brandName") && twinBrand) {
    nextProduct.brandName = twinBrand;
    prefilledFields.push("brandName");
  }

  const twinCategory = twin.businessProfile.category.trim();
  if (!nextProduct.category.trim() && !touchedFields?.has("category") && twinCategory) {
    nextProduct.category = twinCategory;
    prefilledFields.push("category");
  }

  const twinAudience =
    twin.audienceProfile.demographics.trim() || twin.audienceProfile.name.trim();
  if (!nextProduct.targetAudience.trim() && !touchedFields?.has("targetAudience") && twinAudience) {
    nextProduct.targetAudience = twinAudience;
    prefilledFields.push("targetAudience");
  }

  if (prefilledFields.length === 0) {
    return { brief, prefilledFields: [] };
  }

  return {
    brief: { ...brief, product: nextProduct },
    prefilledFields,
  };
}

/**
 * Returns saved core offers to display as selectable choices for the product
 * name, or an empty array when the Twin is unsaved or for a different brand.
 */
export function getBusinessTwinCoreOffers(input: {
  campaignBrandName: string;
  twin: BusinessTwin | null | undefined;
  persisted: boolean;
}): string[] {
  const { campaignBrandName, twin, persisted } = input;
  if (!persisted || !twin) return [];
  if (!shouldIncludeBusinessTwin(campaignBrandName, twin.businessProfile.businessName)) {
    return [];
  }
  return twin.businessProfile.coreOffers.map((offer) => offer.trim()).filter(Boolean);
}

export function formatTwinPrefillNotice(fields: readonly TwinPrefillField[]): string | null {
  if (fields.length === 0) return null;
  const labels = fields.map((field) => TWIN_PREFILL_FIELD_LABELS[field]);
  return `Prefilled from your saved Business Twin: ${labels.join(", ")}.`;
}
