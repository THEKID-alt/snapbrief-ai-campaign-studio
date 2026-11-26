import { z } from "zod";

/**
 * Domain schemas shared by client forms, server functions and the AI layer.
 * Everything the AI returns is validated against these before persisting.
 */

export const SECTION_TYPES = ["strategy", "ads", "social", "email", "video", "landing"] as const;
export type SectionType = (typeof SECTION_TYPES)[number];

export const SECTION_LABELS: Record<SectionType, string> = {
  strategy: "Strategy",
  ads: "Ads",
  social: "Social",
  email: "Email",
  video: "Video",
  landing: "Landing Page",
};

export const OBJECTIVES = [
  "Product launch",
  "Increase sales",
  "Brand awareness",
  "Website traffic",
  "Social media growth",
  "Lead generation",
  "Other",
] as const;

export const STYLES = [
  "Premium",
  "Minimal",
  "Bold",
  "Playful",
  "Luxury",
  "Professional",
  "Cinematic",
  "Energetic",
] as const;

export const BRAND_TONES = [
  "Friendly",
  "Confident",
  "Expert",
  "Witty",
  "Warm",
  "Direct",
  "Inspirational",
  "Premium",
] as const;

export const productSchema = z.object({
  name: z.string().min(2, "Product name is required").max(120),
  brandName: z.string().max(120).default(""),
  description: z.string().min(20, "Add at least a sentence or two").max(4000),
  category: z.string().max(120).default(""),
  price: z.string().max(60).default(""),
  benefits: z.string().min(3, "List the main benefits").max(2000),
  features: z.string().max(2000).default(""),
  targetAudience: z.string().min(3, "Describe who this is for").max(1000),
  brandTone: z.string().max(120).default(""),
  sellingPoint: z.string().max(500).default(""),
  cta: z.string().max(120).default(""),
});

export const objectiveSchema = z.object({
  primary: z.string().min(1, "Pick an objective"),
  custom: z.string().max(500).default(""),
});

export const audienceSchema = z.object({
  ageRange: z.string().max(60).default(""),
  location: z.string().max(160).default(""),
  interests: z.string().max(1000).default(""),
  painPoints: z.string().max(1000).default(""),
  desiredOutcome: z.string().max(1000).default(""),
});

export const styleSchema = z.object({
  preset: z.string().min(1, "Pick a style"),
  custom: z.string().max(500).default(""),
});

export const campaignBriefSchema = z.object({
  name: z.string().min(2, "Campaign name is required").max(160),
  product: productSchema,
  objective: objectiveSchema,
  audience: audienceSchema,
  style: styleSchema,
});

export type ProductInfo = z.infer<typeof productSchema>;
export type ObjectiveInfo = z.infer<typeof objectiveSchema>;
export type AudienceInfo = z.infer<typeof audienceSchema>;
export type StyleInfo = z.infer<typeof styleSchema>;
export type CampaignBrief = z.infer<typeof campaignBriefSchema>;

/* ---------- Generated content ---------- */

export const strategySchema = z.object({
  concept: z.string(),
  audienceSummary: z.string(),
  coreMessage: z.string(),
  usp: z.string(),
  positioning: z.string(),
  angle: z.string(),
});

export const adVariationSchema = z.object({
  headline: z.string(),
  primaryText: z.string(),
  description: z.string(),
  cta: z.string(),
});

export const adsSchema = z.object({
  variations: z.array(adVariationSchema).min(1),
});

export const socialPostSchema = z.object({
  platform: z.string(),
  hook: z.string().default(""),
  content: z.string(),
  hashtags: z.string().default(""),
  notes: z.string().default(""),
});

export const socialSchema = z.object({
  posts: z.array(socialPostSchema).min(1),
});

export const emailSchema = z.object({
  subject: z.string(),
  previewText: z.string(),
  body: z.string(),
  cta: z.string(),
});

export const videoSceneSchema = z.object({
  timecode: z.string(),
  visual: z.string(),
  camera: z.string(),
  onScreenText: z.string(),
  voiceover: z.string(),
});

export const videoSchema = z.object({
  duration: z.string(),
  hook: z.string(),
  visualDescription: z.string(),
  scenes: z.array(videoSceneSchema).min(1),
  musicDirection: z.string(),
  finalCta: z.string(),
});

export const landingSchema = z.object({
  heroHeadline: z.string(),
  heroSubheading: z.string(),
  heroCta: z.string(),
  problem: z.string(),
  benefits: z.array(z.string()).min(1),
  features: z.array(z.object({ title: z.string(), description: z.string() })).min(1),
  socialProofPlaceholder: z.string(),
  faq: z.array(z.object({ question: z.string(), answer: z.string() })).min(1),
  finalCta: z.string(),
});

export const sectionSchemas = {
  strategy: strategySchema,
  ads: adsSchema,
  social: socialSchema,
  email: emailSchema,
  video: videoSchema,
  landing: landingSchema,
} satisfies Record<SectionType, z.ZodTypeAny>;

export type StrategyContent = z.infer<typeof strategySchema>;
export type AdVariation = z.infer<typeof adVariationSchema>;
export type SocialPost = z.infer<typeof socialPostSchema>;
export type AdsContent = z.infer<typeof adsSchema>;
export type SocialContent = z.infer<typeof socialSchema>;
export type EmailContent = z.infer<typeof emailSchema>;
export type VideoContent = z.infer<typeof videoSchema>;
export type LandingContent = z.infer<typeof landingSchema>;

export type SectionContentMap = {
  strategy: StrategyContent;
  ads: AdsContent;
  social: SocialContent;
  email: EmailContent;
  video: VideoContent;
  landing: LandingContent;
};

export type CampaignSection = {
  id: string;
  campaign_id: string;
  section_type: SectionType;
  content: unknown;
  is_demo: boolean;
  updated_at: string;
};

export type CampaignRecord = {
  id: string;
  name: string;
  status: string;
  product: ProductInfo;
  objective: ObjectiveInfo;
  audience: AudienceInfo;
  style: StyleInfo;
  is_demo: boolean;
  generated_at: string | null;
  created_at: string;
  updated_at: string;
};

export type CampaignImage = {
  id: string;
  storage_path: string;
  file_name: string;
  content_type: string | null;
  size_bytes: number | null;
};

export type CampaignDetail = {
  campaign: CampaignRecord;
  sections: CampaignSection[];
  images: CampaignImage[];
};

export const emptyBrief = (defaults?: {
  brandName?: string | null;
  brandTone?: string | null;
  targetAudience?: string | null;
}): CampaignBrief => ({
  name: "",
  product: {
    name: "",
    brandName: defaults?.brandName ?? "",
    description: "",
    category: "",
    price: "",
    benefits: "",
    features: "",
    targetAudience: defaults?.targetAudience ?? "",
    brandTone: defaults?.brandTone ?? "",
    sellingPoint: "",
    cta: "",
  },
  objective: { primary: "", custom: "" },
  audience: { ageRange: "", location: "", interests: "", painPoints: "", desiredOutcome: "" },
  style: { preset: "", custom: "" },
});
