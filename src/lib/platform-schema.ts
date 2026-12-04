import { z } from "zod";

/**
 * Schemas for platform adaptation, cross-platform consistency, campaign health
 * and A/B comparison. Everything the AI returns is validated here before it is
 * persisted on the campaign row, so the UI never renders raw model output.
 */

export const PLATFORMS = [
  "instagram",
  "instagram_stories",
  "tiktok",
  "youtube_shorts",
  "facebook",
  "linkedin",
  "landing",
  "email",
] as const;
export type PlatformId = (typeof PLATFORMS)[number];
export const platformIdSchema = z.enum(PLATFORMS);

export const PLATFORM_LABELS: Record<PlatformId, string> = {
  instagram: "Instagram feed",
  instagram_stories: "Instagram Stories",
  tiktok: "TikTok",
  youtube_shorts: "YouTube Shorts",
  facebook: "Facebook",
  linkedin: "LinkedIn",
  landing: "Website",
  email: "Email",
};

export const PLATFORM_BRIEFS: Record<PlatformId, string> = {
  instagram:
    "Visual-first feed/reel caption. Hook in the first line, 80-150 words, warm and aspirational, 3-6 relevant hashtags, one clear CTA.",
  instagram_stories:
    "Full-screen vertical Story (9:16), 3-5 frames. One short line per frame (max ~10 words), thumb-stopping visual direction per frame, interactive sticker idea (poll/question/link), final frame is the CTA. 2-4 hashtags max.",
  tiktok:
    "Native short-form video script. Spoken, casual, fast. Hook within 2 seconds, beat-by-beat lines with rough timings, 15-30 seconds, on-screen text cues, 3-5 hashtags.",
  youtube_shorts:
    "Vertical Short script (9:16), 15-45 seconds. Punchy spoken hook in the first 2 seconds, tight single idea, loop-friendly ending, on-screen text cues, title + 3 hashtags.",
  facebook:
    "Conversational feed post for a slightly older audience. 60-120 words, plain language, benefit-led, one link-style CTA. No hashtag spam (0-2 max).",
  linkedin:
    "Professional, credibility-led post. 100-200 words, outcome and value framing, no hype or emoji spam, first-person where natural, clear professional CTA.",
  landing:
    "Website/landing page copy: headline, subheadline, 3 benefit blocks with title + line, short social-proof or reassurance line, primary CTA and secondary CTA.",
  email:
    "Marketing email: subject line, preview text, greeting, 120-220 word body in short paragraphs, single primary CTA button label, sign-off.",
};

export const PLATFORM_SUPPORTS_HASHTAGS: Record<PlatformId, boolean> = {
  instagram: true,
  instagram_stories: true,
  tiktok: true,
  youtube_shorts: true,
  facebook: true,
  linkedin: true,
  landing: false,
  email: false,
};

/** Normalizes and validates one platform adaptation before persisting it. */
export function normalizePlatformAdaptation(input: unknown): PlatformAdaptation {
  const parsed = platformAdaptationSchema.parse(input);
  const body = parsed.body.trim();
  if (!body) {
    throw new Error(`Add body copy for ${PLATFORM_LABELS[parsed.platform]} before saving.`);
  }
  const hashtags = PLATFORM_SUPPORTS_HASHTAGS[parsed.platform]
    ? Array.from(
        new Set(
          parsed.hashtags
            .map((tag) => tag.trim())
            .filter(Boolean)
            .map((tag) => (tag.startsWith("#") ? tag : `#${tag.replace(/^#+/, "")}`)),
        ),
      )
    : [];
  return {
    ...parsed,
    format: parsed.format.trim(),
    tone: parsed.tone.trim(),
    headline: parsed.headline.trim(),
    body,
    cta: parsed.cta.trim(),
    hashtags,
    notes: parsed.notes.trim(),
  };
}

export const platformAdaptationSchema = z.object({
  platform: platformIdSchema,
  format: z.string().default(""),
  tone: z.string().default(""),
  headline: z.string().default(""),
  body: z.string().default(""),
  cta: z.string().default(""),
  hashtags: z.array(z.string()).default([]),
  notes: z.string().default(""),
  edited: z.boolean().default(false),
  model: z.string().default(""),
  updatedAt: z.string().default(""),
});
export type PlatformAdaptation = z.infer<typeof platformAdaptationSchema>;

export const platformAdaptationsSchema = z.object({
  items: z.array(platformAdaptationSchema).default([]),
  updatedAt: z.string().default(""),
});
export type PlatformAdaptations = z.infer<typeof platformAdaptationsSchema>;

/** Model-facing shape (platform is assigned by the server). */
export const aiAdaptationSchema = z.object({
  format: z.string().default(""),
  tone: z.string().default(""),
  headline: z.string().default(""),
  body: z.string().min(1),
  cta: z.string().default(""),
  hashtags: z.array(z.string()).default([]),
  notes: z.string().default(""),
});

/* ---------------- Cross-platform consistency ---------------- */

export const CONSISTENCY_DIMENSIONS = [
  "brandIdentity",
  "coreMessage",
  "cta",
  "productTruth",
  "creativeSystem",
] as const;
export type ConsistencyDimension = (typeof CONSISTENCY_DIMENSIONS)[number];

export const CONSISTENCY_LABELS: Record<ConsistencyDimension, string> = {
  brandIdentity: "Brand identity",
  coreMessage: "Core message",
  cta: "Call to action",
  productTruth: "Product truth",
  creativeSystem: "Creative system",
};

export const CONSISTENCY_DIMENSION_DESCRIPTIONS: Record<ConsistencyDimension, string> = {
  brandIdentity: "Voice, tone, and brand personality stay recognizable across platforms.",
  coreMessage: "Main value proposition and audience framing remain aligned.",
  cta: "Calls to action guide the audience toward a coherent next step.",
  productTruth: "Product facts, offer details, and claims match without contradictions.",
  creativeSystem: "Visual and verbal framing feels like one campaign, not unrelated posts.",
};

export const consistencyIssueSchema = z.object({
  dimension: z.enum(CONSISTENCY_DIMENSIONS).default("coreMessage"),
  platform: z.string().default(""),
  severity: z.enum(["high", "medium", "low"]).default("medium"),
  problem: z.string().default(""),
  fix: z.string().default(""),
  intentional: z.boolean().default(false),
});
export type ConsistencyIssue = z.infer<typeof consistencyIssueSchema>;

export const consistencyCheckSchema = z.object({
  score: z.number().min(0).max(100).default(0),
  summary: z.string().default(""),
  scores: z
    .object({
      brandIdentity: z.number().min(0).max(100).default(0),
      coreMessage: z.number().min(0).max(100).default(0),
      cta: z.number().min(0).max(100).default(0),
      productTruth: z.number().min(0).max(100).default(0),
      creativeSystem: z.number().min(0).max(100).default(0),
    })
    .default({}),
  dimensionNotes: z.record(z.string(), z.string()).default({}),
  issues: z.array(consistencyIssueSchema).default([]),
  intentionalDifferences: z.array(z.string()).default([]),
  platformsChecked: z.array(z.string()).default([]),
  model: z.string().default(""),
  updatedAt: z.string().default(""),
});
export type ConsistencyCheck = z.infer<typeof consistencyCheckSchema>;

/* ---------------- Campaign health ---------------- */

export const HEALTH_DIMENSIONS = [
  "clarity",
  "persuasion",
  "consistency",
  "quality",
  "ctaStrength",
  "completeness",
] as const;
export type HealthDimension = (typeof HEALTH_DIMENSIONS)[number];

export const HEALTH_LABELS: Record<HealthDimension, string> = {
  clarity: "Clarity",
  persuasion: "Persuasion",
  consistency: "Consistency",
  quality: "Quality",
  ctaStrength: "CTA strength",
  completeness: "Completeness",
};

export const HEALTH_DIMENSION_DESCRIPTIONS: Record<HealthDimension, string> = {
  clarity: "How quickly the audience understands what the product is and why it matters.",
  persuasion: "Strength of the angle, benefits, and audience relevance in the actual copy.",
  consistency: "Alignment between brand voice, persona, product truth, and channel messaging.",
  quality: "Specificity, polish, and native fit of the generated campaign assets.",
  ctaStrength: "Clarity and friction-free motivation of the calls to action.",
  completeness: "Coverage across core campaign sections, adaptations, and production assets.",
};

export const healthSchema = z.object({
  score: z.number().min(0).max(100),
  summary: z.string().default(""),
  dimensions: z
    .object({
      clarity: z.number().min(0).max(100).default(0),
      persuasion: z.number().min(0).max(100).default(0),
      consistency: z.number().min(0).max(100).default(0),
      quality: z.number().min(0).max(100).default(0),
      ctaStrength: z.number().min(0).max(100).default(0),
      completeness: z.number().min(0).max(100).default(0),
    })
    .default({}),
  dimensionNotes: z.record(z.string(), z.string()).default({}),
  strengths: z.array(z.string()).default([]),
  weaknesses: z.array(z.string()).default([]),
  recommendations: z
    .array(
      z.object({
        title: z.string().default(""),
        detail: z.string().default(""),
        priority: z.enum(["high", "medium", "low"]).default("medium"),
        target: z.string().default(""),
      }),
    )
    .default([]),
  warnings: z.array(z.string()).default([]),
  /** True when the reviewed content included seeded demo sections. */
  demoData: z.boolean().default(false),
  sectionsReviewed: z.number().int().nonnegative().default(0),
  model: z.string().default(""),
  createdAt: z.string().default(""),
});
export type CampaignHealth = z.infer<typeof healthSchema>;

export const healthHistorySchema = z.object({
  items: z.array(healthSchema).default([]),
});

/* ---------------- A/B comparison ---------------- */

export const comparisonSchema = z.object({
  id: z.string(),
  kind: z.enum(["variation", "asset", "adaptation"]).default("variation"),
  leftId: z.string().default(""),
  rightId: z.string().default(""),
  /** Optional third side for A/B/C comparisons. Empty when unused. */
  thirdId: z.string().default(""),
  leftLabel: z.string().default(""),
  rightLabel: z.string().default(""),
  thirdLabel: z.string().default(""),
  /**
   * The owner's preferred side — a creative hypothesis only. SnapBrief never
   * measures real performance, so no metric is stored or invented here.
   */
  winner: z.enum(["left", "right", "third", "undecided"]).default("undecided"),
  notes: z.string().default(""),
  createdAt: z.string().default(""),
  updatedAt: z.string().default(""),
});
export type Comparison = z.infer<typeof comparisonSchema>;

export const comparisonsSchema = z.object({
  items: z.array(comparisonSchema).default([]),
});

/* ---------------- Saved hooks ---------------- */

export const savedHookSchema = z.object({
  id: z.string(),
  hook: z.string(),
  why: z.string().default(""),
  style: z.string().default(""),
  channel: z.string().default(""),
  savedAt: z.string().default(""),
});
export type SavedHook = z.infer<typeof savedHookSchema>;

export const savedHooksSchema = z.object({
  items: z.array(savedHookSchema).default([]),
});
