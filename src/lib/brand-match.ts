/**
 * Brand matching for persisted Business Twin and Brand Kit context.
 *
 * Names are compared after trimming, collapsing whitespace, and lower-casing so
 * cosmetic differences do not cause a different brand to be mixed in.
 */

export type BrandName = string | null | undefined;

export type BrandContextSelection = {
  includeBrandKit: boolean;
  includeBusinessTwin: boolean;
  excludedBrandKit: boolean;
  excludedBusinessTwin: boolean;
};

export function normalizeBrandName(name: BrandName): string {
  return (name ?? "").replace(/\s+/g, " ").trim().toLowerCase();
}

export function brandNamesMatch(first: BrandName, second: BrandName): boolean {
  const left = normalizeBrandName(first);
  const right = normalizeBrandName(second);
  return left === right;
}

function shouldInclude(campaignBrand: BrandName, savedName: BrandName): boolean {
  const campaign = normalizeBrandName(campaignBrand);
  const saved = normalizeBrandName(savedName);
  // A blank campaign brand or a saved record without a name keeps using it.
  if (!campaign || !saved) return true;
  return campaign === saved;
}

export function shouldIncludeBrandKit(campaignBrand: BrandName, brandKitName: BrandName): boolean {
  return shouldInclude(campaignBrand, brandKitName);
}

export function shouldIncludeBusinessTwin(
  campaignBrand: BrandName,
  businessTwinName: BrandName,
): boolean {
  return shouldInclude(campaignBrand, businessTwinName);
}

export function selectBrandContext(input: {
  campaignBrand?: BrandName;
  brandKitName?: BrandName;
  businessTwinName?: BrandName;
}): BrandContextSelection {
  const includeBrandKit = shouldIncludeBrandKit(input.campaignBrand, input.brandKitName);
  const includeBusinessTwin = shouldIncludeBusinessTwin(
    input.campaignBrand,
    input.businessTwinName,
  );

  return {
    includeBrandKit,
    includeBusinessTwin,
    excludedBrandKit: !includeBrandKit,
    excludedBusinessTwin: !includeBusinessTwin,
  };
}

export function resolveCampaignBrand(input: {
  campaignBrand?: BrandName;
  businessTwinName?: BrandName;
  brandKitName?: BrandName;
}): string | null {
  const campaign = normalizeBrandName(input.campaignBrand);
  if (campaign) return campaign;
  return (
    normalizeBrandName(input.businessTwinName) || normalizeBrandName(input.brandKitName) || null
  );
}

export function memoryBrandMatches(
  memoryBrand: BrandName,
  input: {
    campaignBrand?: BrandName;
    businessTwinName?: BrandName;
    brandKitName?: BrandName;
  },
): boolean {
  const brand = resolveCampaignBrand(input);
  if (!brand) return false;
  return normalizeBrandName(memoryBrand) === brand;
}
