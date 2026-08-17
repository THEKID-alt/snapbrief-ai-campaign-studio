import { z } from "zod";

/**
 * Schemas for the MarketingDirector layer: product intelligence, persona,
 * campaign brief, angles, competitor analysis, asset plan, review and
 * recommendations. Everything the AI produces is validated against these
 * before it is persisted, so the UI never renders unvalidated model output.
 */

export const productIntelligenceSchema = z.object({
  summary: z.string(),
  category: z.string().default(""),
  appearance: z.string().default(""),
  features: z.array(z.string()).default([]),
  benefits: z.array(z.string()).default([]),
  emotionalBenefits: z.array(z.string()).default([]),
  useCases: z.array(z.string()).default([]),
  likelyAudience: z.array(z.string()).default([]),
  differentiators: z.array(z.string()).default([]),
  objections: z.array(z.string()).default([]),
  weaknesses: z.array(z.string()).default([]),
  sellingPoints: z.array(z.string()).default([]),
  opportunities: z.array(z.string()).default([]),
  uncertainties: z.array(z.string()).default([]),
  imagesAnalysed: z.number().int().nonnegative().default(0),
});
export type ProductIntelligence = z.infer<typeof productIntelligenceSchema>;

export const clarifyingQuestionsSchema = z.object({
  needsMoreInfo: z.boolean(),
  questions: z
    .array(
      z.object({
        id: z.string(),
        question: z.string(),
        why: z.string().default(""),
        options: z.array(z.string()).default([]),
      }),
    )
    .default([]),
});
export type ClarifyingQuestions = z.infer<typeof clarifyingQuestionsSchema>;

export const personaSchema = z.object({
  name: z.string(),
  demographics: z.string(),
  lifestyle: z.string(),
  goals: z.array(z.string()).default([]),
  problems: z.array(z.string()).default([]),
  motivations: z.array(z.string()).default([]),
  buyingTriggers: z.array(z.string()).default([]),
  objections: z.array(z.string()).default([]),
  desiredOutcomes: z.array(z.string()).default([]),
  whereTheySpendTime: z.array(z.string()).default([]),
});
export type Persona = z.infer<typeof personaSchema>;

export const assetPlanItemSchema = z.object({
  kind: z.enum(["image", "video", "audio"]),
  purpose: z.string(),
  title: z.string(),
  description: z.string().default(""),
  prompt: z.string().default(""),
  aspectRatio: z.string().default("16:9"),
  priority: z.number().int().min(1).max(5).default(3),
});
export type AssetPlanItem = z.infer<typeof assetPlanItemSchema>;

export const assetPlanSchema = z.object({
  reasoning: z.string().default(""),
  items: z.array(assetPlanItemSchema).default([]),
});
export type AssetPlan = z.infer<typeof assetPlanSchema>;

export const creativeBibleSchema = z.object({
  productIdentity: z.string().default(""),
  brandIdentity: z.string().default(""),
  visualStyle: z.string().default(""),
  colorDirection: z.string().default(""),
  photographyStyle: z.string().default(""),
  typographyPreference: z.string().default(""),
  tone: z.string().default(""),
  coreMessage: z.string().default(""),
  cta: z.string().default(""),
  wordsToUse: z.array(z.string()).default([]),
  wordsToAvoid: z.array(z.string()).default([]),
});
export type CreativeBible = z.infer<typeof creativeBibleSchema>;

export const campaignBriefDocSchema = z.object({
  concept: z.string(),
  targetAudience: z.string(),
  positioning: z.string(),
  coreMessage: z.string(),
  usp: z.string(),
  angle: z.string(),
  creativeDirection: z.string(),
  tone: z.string(),
  cta: z.string(),
  recommendedChannels: z.array(z.string()).default([]),
  recommendedAssets: z.array(z.string()).default([]),
  creativeBible: creativeBibleSchema.default({}),
  assetPlan: assetPlanSchema.default({ reasoning: "", items: [] }),
});
export type CampaignBriefDoc = z.infer<typeof campaignBriefDocSchema>;

export const anglesSchema = z.object({
  angles: z
    .array(
      z.object({
        title: z.string(),
        rationale: z.string().default(""),
        headlineExample: z.string().default(""),
        bestFor: z.string().default(""),
        strength: z.number().min(0).max(100).default(50),
      }),
    )
    .min(1),
  recommended: z.string(),
  why: z.string().default(""),
});
export type Angles = z.infer<typeof anglesSchema>;

export const competitorAnalysisSchema = z.object({
  researched: z.boolean().default(false),
  competitors: z
    .array(
      z.object({
        name: z.string(),
        positioning: z.string().default(""),
        messaging: z.string().default(""),
        visualDirection: z.string().default(""),
        pricing: z.string().default(""),
        presentation: z.string().default(""),
        evidence: z.enum(["researched", "hypothesis"]).default("hypothesis"),
      }),
    )
    .default([]),
  yourBrand: z.object({
    positioning: z.string().default(""),
    messaging: z.string().default(""),
    visualDirection: z.string().default(""),
  }),
  opportunities: z.array(z.string()).default([]),
  messagingGaps: z.array(z.string()).default([]),
  differentiation: z.array(z.string()).default([]),
});
export type CompetitorAnalysis = z.infer<typeof competitorAnalysisSchema>;

export const reviewSchema = z.object({
  score: z.number().min(0).max(100),
  summary: z.string(),
  strengths: z.array(z.string()).default([]),
  weaknesses: z.array(z.string()).default([]),
  recommendations: z
    .array(
      z.object({
        title: z.string(),
        detail: z.string().default(""),
        priority: z.enum(["high", "medium", "low"]).default("medium"),
        action: z
          .enum([
            "generate_section",
            "regenerate_section",
            "generate_image",
            "generate_video",
            "generate_voiceover",
            "edit_brief",
            "review",
            "none",
          ])
          .default("none"),
        target: z.string().default(""),
      }),
    )
    .default([]),
});
export type CampaignReview = z.infer<typeof reviewSchema>;

export const directorEditSchema = z.object({
  explanation: z.string(),
  intent: z.string().default(""),
  sectionsToRegenerate: z.array(z.string()).default([]),
  creativeBibleUpdates: creativeBibleSchema.partial().default({}),
  briefUpdates: campaignBriefDocSchema.partial().default({}),
  newAssets: z.array(assetPlanItemSchema).default([]),
});
export type DirectorEdit = z.infer<typeof directorEditSchema>;

export const brandKitSchema = z.object({
  brandName: z.string().max(160).default(""),
  logoPath: z.string().max(512).default(""),
  colors: z.array(z.string().max(40)).max(8).default([]),
  typography: z.string().max(200).default(""),
  description: z.string().max(2000).default(""),
  tone: z.string().max(200).default(""),
  audience: z.string().max(1000).default(""),
  visualStyle: z.string().max(500).default(""),
  cta: z.string().max(160).default(""),
  language: z.string().max(80).default(""),
  wordsToUse: z.array(z.string().max(60)).max(30).default([]),
  wordsToAvoid: z.array(z.string().max(60)).max(30).default([]),
});
export type BrandKit = z.infer<typeof brandKitSchema>;

export const emptyBrandKit = (): BrandKit => brandKitSchema.parse({});

export type CampaignAsset = {
  id: string;
  campaign_id: string;
  kind: "image" | "video" | "audio";
  purpose: string;
  name: string;
  status: "pending" | "generating" | "ready" | "failed";
  provider: string | null;
  model: string | null;
  prompt: string | null;
  storage_path: string | null;
  mime_type: string | null;
  duration_seconds: number | null;
  aspect_ratio: string | null;
  version: number;
  parent_asset_id: string | null;
  is_selected: boolean;
  error: string | null;
  external_job_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
  updated_at: string;
  url?: string | null;
};
