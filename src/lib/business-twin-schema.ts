import { z } from "zod";
import { brandKitSchema, personaSchema } from "./intelligence-schema";

/**
 * SnapBrief Business Twin schemas and pure helpers.
 * Stores persistent workspace-level business/creator intelligence while
 * explicitly separating verified/researched evidence from unverified hypotheses
 * and AI assumptions.
 */

export const EVIDENCE_STATUSES = ["verified", "researched", "hypothesis", "ai_assumption"] as const;
export type EvidenceStatus = (typeof EVIDENCE_STATUSES)[number];
export const evidenceStatusSchema = z.enum(EVIDENCE_STATUSES);

export const EVIDENCE_STATUS_META: Record<
  EvidenceStatus,
  { label: string; shortLabel: string; trustGroup: "grounded" | "unverified"; description: string }
> = {
  verified: {
    label: "Verified (Owner / Direct Proof)",
    shortLabel: "Verified",
    trustGroup: "grounded",
    description: "Confirmed directly by the business owner, customer data, or primary proof.",
  },
  researched: {
    label: "Researched (External Source)",
    shortLabel: "Researched",
    trustGroup: "grounded",
    description: "Backed by an explicit external source, interview, review, or public record.",
  },
  hypothesis: {
    label: "Hypothesis (Unverified)",
    shortLabel: "Hypothesis",
    trustGroup: "unverified",
    description: "Working assumption that has not yet been validated with evidence.",
  },
  ai_assumption: {
    label: "AI Assumption (Unverified)",
    shortLabel: "AI Assumption",
    trustGroup: "unverified",
    description: "AI-suggested pattern or inference — never treat as verified fact.",
  },
};

export const BUSINESS_TYPES = [
  "small_business",
  "creator",
  "ecommerce",
  "saas",
  "agency",
  "local_service",
  "other",
] as const;
export type BusinessType = (typeof BUSINESS_TYPES)[number];
export const businessTypeSchema = z.enum(BUSINESS_TYPES);

export const BUSINESS_TYPE_LABELS: Record<BusinessType, string> = {
  small_business: "Small business",
  creator: "Creator / Solo brand",
  ecommerce: "E-commerce / DTC",
  saas: "SaaS / Software",
  agency: "Agency / Consultancy",
  local_service: "Local service",
  other: "Other",
};

export const INSIGHT_CATEGORIES = [
  "trend",
  "customer_pain",
  "messaging_gap",
  "opportunity",
  "objection",
  "channel",
] as const;
export type InsightCategory = (typeof INSIGHT_CATEGORIES)[number];
export const insightCategorySchema = z.enum(INSIGHT_CATEGORIES);

export const INSIGHT_CATEGORY_LABELS: Record<InsightCategory, string> = {
  trend: "Market trend",
  customer_pain: "Customer pain",
  messaging_gap: "Messaging gap",
  opportunity: "Opportunity",
  objection: "Buying objection",
  channel: "Channel insight",
};

export const SOURCE_TYPES = [
  "owner_verified",
  "customer_interview",
  "analytics_report",
  "public_url",
  "sales_call",
  "review",
  "other",
] as const;
export type SourceType = (typeof SOURCE_TYPES)[number];
export const sourceTypeSchema = z.enum(SOURCE_TYPES);

export const SOURCE_TYPE_LABELS: Record<SourceType, string> = {
  owner_verified: "Owner-verified fact",
  customer_interview: "Customer interview",
  analytics_report: "Analytics / internal report",
  public_url: "Public webpage / listing",
  sales_call: "Sales / discovery call",
  review: "Customer review / testimonial",
  other: "Other source",
};

const shortList = (maxItems = 25, maxLen = 200) =>
  z.array(z.string().trim().min(1).max(maxLen)).max(maxItems).default([]);

export const twinBusinessProfileSchema = z.object({
  businessName: z.string().trim().max(160).default(""),
  businessType: businessTypeSchema.default("small_business"),
  category: z.string().trim().max(160).default(""),
  website: z.string().trim().max(300).default(""),
  summary: z.string().trim().max(2500).default(""),
  coreOffers: shortList(20, 200),
  valueProposition: z.string().trim().max(1000).default(""),
  proofPoints: shortList(20, 240),
  brandVoice: z.string().trim().max(300).default(""),
  constraints: shortList(20, 240),
  evidenceStatus: evidenceStatusSchema.default("hypothesis"),
});
export type TwinBusinessProfile = z.infer<typeof twinBusinessProfileSchema>;

/** Reuses the canonical personaSchema fields from intelligence-schema.ts. */
export const twinAudienceProfileSchema = personaSchema.extend({
  name: z.string().trim().max(160).default(""),
  demographics: z.string().trim().max(1000).default(""),
  lifestyle: z.string().trim().max(1000).default(""),
  evidenceStatus: evidenceStatusSchema.default("hypothesis"),
});
export type TwinAudienceProfile = z.infer<typeof twinAudienceProfileSchema>;

export const twinPositioningSchema = z.object({
  positioningStatement: z.string().trim().max(1200).default(""),
  usp: z.string().trim().max(600).default(""),
  brandPromise: z.string().trim().max(600).default(""),
  differentiators: shortList(20, 240),
  messagingPillars: shortList(15, 240),
  wordsToUse: shortList(30, 80),
  wordsToAvoid: shortList(30, 80),
  evidenceStatus: evidenceStatusSchema.default("hypothesis"),
});
export type TwinPositioning = z.infer<typeof twinPositioningSchema>;

export const twinCompetitorSchema = z.object({
  id: z.string().trim().min(1).max(80),
  name: z.string().trim().min(1, "Competitor name is required").max(160),
  website: z.string().trim().max(300).default(""),
  positioning: z.string().trim().max(800).default(""),
  messaging: z.string().trim().max(800).default(""),
  pricing: z.string().trim().max(300).default(""),
  strengths: shortList(15, 200),
  weaknesses: shortList(15, 200),
  evidenceStatus: evidenceStatusSchema.default("hypothesis"),
  sourceIds: z.array(z.string().trim().min(1).max(80)).max(20).default([]),
  sourceNote: z.string().trim().max(500).default(""),
});
export type TwinCompetitor = z.infer<typeof twinCompetitorSchema>;

export const twinMarketInsightSchema = z.object({
  id: z.string().trim().min(1).max(80),
  category: insightCategorySchema.default("opportunity"),
  title: z.string().trim().min(1, "Insight title is required").max(200),
  detail: z.string().trim().max(1500).default(""),
  evidenceStatus: evidenceStatusSchema.default("hypothesis"),
  sourceIds: z.array(z.string().trim().min(1).max(80)).max(20).default([]),
  sourceNote: z.string().trim().max(500).default(""),
});
export type TwinMarketInsight = z.infer<typeof twinMarketInsightSchema>;

export const twinEvidenceSourceSchema = z.object({
  id: z.string().trim().min(1).max(80),
  title: z.string().trim().min(1, "Source title is required").max(200),
  sourceType: sourceTypeSchema.default("owner_verified"),
  url: z.string().trim().max(500).default(""),
  summary: z.string().trim().max(1500).default(""),
  excerpt: z.string().trim().max(1500).default(""),
  verifiedAt: z.string().trim().max(40).default(""),
  evidenceStatus: evidenceStatusSchema.default("researched"),
});
export type TwinEvidenceSource = z.infer<typeof twinEvidenceSourceSchema>;

export const businessTwinSchema = z.object({
  businessProfile: twinBusinessProfileSchema.default({}),
  audienceProfile: twinAudienceProfileSchema.default({}),
  positioning: twinPositioningSchema.default({}),
  competitors: z.array(twinCompetitorSchema).max(40).default([]),
  marketInsights: z.array(twinMarketInsightSchema).max(60).default([]),
  evidenceSources: z.array(twinEvidenceSourceSchema).max(80).default([]),
});
export type BusinessTwin = z.infer<typeof businessTwinSchema>;

export const emptyBusinessTwin = (): BusinessTwin => businessTwinSchema.parse({});

/**
 * Validates and cleans a BusinessTwin payload, stripping any dangling sourceIds
 * that reference deleted evidence sources.
 */
export function sanitizeBusinessTwin(input: unknown): BusinessTwin {
  const parsed = businessTwinSchema.parse(input ?? {});
  const validSourceIds = new Set(parsed.evidenceSources.map((source) => source.id));
  return {
    ...parsed,
    competitors: parsed.competitors.map((comp) => ({
      ...comp,
      sourceIds: comp.sourceIds.filter((id) => validSourceIds.has(id)),
    })),
    marketInsights: parsed.marketInsights.map((insight) => ({
      ...insight,
      sourceIds: insight.sourceIds.filter((id) => validSourceIds.has(id)),
    })),
  };
}

export function isGroundedStatus(status: EvidenceStatus): boolean {
  return EVIDENCE_STATUS_META[status].trustGroup === "grounded";
}

function hasBusinessProfileContent(profile: TwinBusinessProfile): boolean {
  return Boolean(
    profile.businessName ||
    profile.category ||
    profile.summary ||
    profile.valueProposition ||
    profile.coreOffers.length > 0 ||
    profile.proofPoints.length > 0,
  );
}

function hasAudienceContent(audience: TwinAudienceProfile): boolean {
  return Boolean(
    audience.name ||
    audience.demographics ||
    audience.lifestyle ||
    audience.goals.length > 0 ||
    audience.problems.length > 0 ||
    audience.buyingTriggers.length > 0,
  );
}

function hasPositioningContent(pos: TwinPositioning): boolean {
  return Boolean(
    pos.positioningStatement ||
    pos.usp ||
    pos.brandPromise ||
    pos.differentiators.length > 0 ||
    pos.messagingPillars.length > 0,
  );
}

/** True when any field across the Business Twin has been populated or prefilled. */
export function hasAnyBusinessTwinContent(twin: BusinessTwin): boolean {
  return Boolean(
    hasBusinessProfileContent(twin.businessProfile) ||
    twin.businessProfile.website ||
    twin.businessProfile.brandVoice ||
    twin.businessProfile.constraints.length > 0 ||
    hasAudienceContent(twin.audienceProfile) ||
    hasPositioningContent(twin.positioning) ||
    twin.positioning.wordsToUse.length > 0 ||
    twin.positioning.wordsToAvoid.length > 0 ||
    twin.competitors.length > 0 ||
    twin.marketInsights.length > 0 ||
    twin.evidenceSources.length > 0,
  );
}

export type BusinessTwinEvidenceSummary = {
  verified: number;
  researched: number;
  hypothesis: number;
  aiAssumption: number;
  groundedTotal: number;
  unverifiedTotal: number;
  totalTracked: number;
  evidenceSourcesCount: number;
  sectionsCompleted: number;
  totalSections: number;
};

/** Counts verified/researched items vs unverified hypotheses/AI assumptions. */
export function summarizeBusinessTwinEvidence(twin: BusinessTwin): BusinessTwinEvidenceSummary {
  const statuses: EvidenceStatus[] = [];
  let sectionsCompleted = 0;

  if (hasBusinessProfileContent(twin.businessProfile)) {
    statuses.push(twin.businessProfile.evidenceStatus);
    sectionsCompleted += 1;
  }
  if (hasAudienceContent(twin.audienceProfile)) {
    statuses.push(twin.audienceProfile.evidenceStatus);
    sectionsCompleted += 1;
  }
  if (hasPositioningContent(twin.positioning)) {
    statuses.push(twin.positioning.evidenceStatus);
    sectionsCompleted += 1;
  }
  if (twin.competitors.length > 0) {
    sectionsCompleted += 1;
    for (const c of twin.competitors) statuses.push(c.evidenceStatus);
  }
  if (twin.marketInsights.length > 0) {
    sectionsCompleted += 1;
    for (const i of twin.marketInsights) statuses.push(i.evidenceStatus);
  }
  if (twin.evidenceSources.length > 0) {
    sectionsCompleted += 1;
  }

  let verified = 0;
  let researched = 0;
  let hypothesis = 0;
  let aiAssumption = 0;
  for (const s of statuses) {
    if (s === "verified") verified += 1;
    else if (s === "researched") researched += 1;
    else if (s === "hypothesis") hypothesis += 1;
    else aiAssumption += 1;
  }

  return {
    verified,
    researched,
    hypothesis,
    aiAssumption,
    groundedTotal: verified + researched,
    unverifiedTotal: hypothesis + aiAssumption,
    totalTracked: statuses.length,
    evidenceSourcesCount: twin.evidenceSources.length,
    sectionsCompleted,
    totalSections: 6,
  };
}

/**
 * Builds a prompt-safe summary of the Business Twin that strictly separates
 * verified/researched facts from unverified hypotheses and AI assumptions.
 */
export function formatBusinessTwinForPrompt(twin: BusinessTwin | null | undefined): string {
  if (!twin) return "";
  const grounded: Record<string, unknown> = {};
  const unverified: Record<string, unknown> = {};

  if (hasBusinessProfileContent(twin.businessProfile)) {
    const target = isGroundedStatus(twin.businessProfile.evidenceStatus) ? grounded : unverified;
    target["businessProfile"] = twin.businessProfile;
  }
  if (hasAudienceContent(twin.audienceProfile)) {
    const target = isGroundedStatus(twin.audienceProfile.evidenceStatus) ? grounded : unverified;
    target["audienceProfile"] = twin.audienceProfile;
  }
  if (hasPositioningContent(twin.positioning)) {
    const target = isGroundedStatus(twin.positioning.evidenceStatus) ? grounded : unverified;
    target["positioning"] = twin.positioning;
  }

  const groundedCompetitors = twin.competitors.filter((c) => isGroundedStatus(c.evidenceStatus));
  const unverifiedCompetitors = twin.competitors.filter((c) => !isGroundedStatus(c.evidenceStatus));
  if (groundedCompetitors.length > 0) grounded["competitors"] = groundedCompetitors;
  if (unverifiedCompetitors.length > 0) unverified["competitors"] = unverifiedCompetitors;

  const groundedInsights = twin.marketInsights.filter((i) => isGroundedStatus(i.evidenceStatus));
  const unverifiedInsights = twin.marketInsights.filter((i) => !isGroundedStatus(i.evidenceStatus));
  if (groundedInsights.length > 0) grounded["marketInsights"] = groundedInsights;
  if (unverifiedInsights.length > 0) unverified["marketInsights"] = unverifiedInsights;

  const blocks: string[] = [];
  if (Object.keys(grounded).length > 0) {
    blocks.push(
      `Business Twin — Verified & Researched Facts (authoritative source of truth): ${JSON.stringify(grounded)}`,
    );
  }
  if (Object.keys(unverified).length > 0) {
    blocks.push(
      `Business Twin — Unverified Hypotheses & AI Assumptions (use as directional context only; never state as verified fact): ${JSON.stringify(unverified)}`,
    );
  }
  if (twin.evidenceSources.length > 0) {
    blocks.push(
      `Business Twin — Stored Evidence & Sources: ${JSON.stringify(
        twin.evidenceSources.map((s) => ({
          id: s.id,
          title: s.title,
          sourceType: s.sourceType,
          evidenceStatus: s.evidenceStatus,
          url: s.url || undefined,
          summary: s.summary || undefined,
        })),
      )}`,
    );
  }

  return blocks.join("\n");
}

/** Prefills an initial unsaved Business Twin draft from existing profile & Brand Kit defaults. */
export function prefillBusinessTwinFromProfile(
  profile: {
    brand_name?: string | null;
    brand_description?: string | null;
    brand_website?: string | null;
    default_brand_tone?: string | null;
    default_target_audience?: string | null;
    brand_kit?: unknown;
  } | null,
): BusinessTwin {
  if (!profile) return emptyBusinessTwin();
  const kit = brandKitSchema.safeParse(profile.brand_kit ?? {});
  const parsedKit = kit.success ? kit.data : null;

  const businessName = parsedKit?.brandName || profile.brand_name || "";
  const website = profile.brand_website || "";
  const summary = parsedKit?.description || profile.brand_description || "";
  const brandVoice = parsedKit?.tone || profile.default_brand_tone || "";
  const hasPrefilledBusiness = Boolean(
    businessName.trim() || website.trim() || summary.trim() || brandVoice.trim(),
  );

  return businessTwinSchema.parse({
    businessProfile: {
      businessName,
      website,
      summary,
      brandVoice,
      evidenceStatus: hasPrefilledBusiness ? "verified" : "hypothesis",
    },
    audienceProfile: {
      demographics: parsedKit?.audience || profile.default_target_audience || "",
      evidenceStatus: "hypothesis",
    },
    positioning: {
      wordsToUse: parsedKit?.wordsToUse ?? [],
      wordsToAvoid: parsedKit?.wordsToAvoid ?? [],
      evidenceStatus: "hypothesis",
    },
  });
}
