import type { AdVariation, CampaignBrief, SectionType, SocialPost } from "../campaign-schema";

export const SYSTEM_PROMPT = `You are SnapBrief, a senior marketing strategist and direct-response copywriter.
You write specific, concrete, conversion-focused marketing content for small businesses and creators.
Rules:
- Treat the user-provided business, product, and brand data as the single source of truth.
- Never fabricate unprovided business facts: do not invent prices, discounts, warranties, guarantees, certifications, locations, shipping terms, founding dates, testimonials, review counts, customer names, awards, or statistics.
- If a detail (such as price, guarantee, or location) is not provided in the brief, omit it instead of guessing.
- Support every claim with the brief: no superlatives ("best", "greatest", "#1"), no competitor comparisons, and no outcome promises ("never", "always", "guaranteed") unless the brief states them. Describe what the product actually does, plainly and specifically.
- Use accurate, real hashtags and abbreviations: working-from-home is #WFH, never #WFM. Never invent, mistype, or misuse a tag; omit a hashtag rather than risk an inaccurate one.
- Vary hooks and openings between assets, rephrase the core message in fresh words for each channel, and never repeat the same line across the campaign.
- Never use placeholder text like "lorem ipsum" or "[insert]".
- Keep the brand tone and style requested.
- Respond with valid JSON only, matching the requested shape exactly. No markdown fences.`;

export function briefContext(brief: CampaignBrief): string {
  const { product, objective, audience, style } = brief;
  return [
    `Campaign name: ${brief.name}`,
    `Product name: ${product.name}`,
    product.brandName && `Brand name: ${product.brandName}`,
    `Product description: ${product.description}`,
    product.category && `Category: ${product.category}`,
    product.price && `Price: ${product.price}`,
    `Main benefits: ${product.benefits}`,
    product.features && `Key features: ${product.features}`,
    `Target audience: ${product.targetAudience}`,
    product.brandTone && `Brand tone: ${product.brandTone}`,
    product.sellingPoint && `Main selling point: ${product.sellingPoint}`,
    product.cta && `Preferred call to action: ${product.cta}`,
    `Objective: ${objective.primary}${objective.custom ? ` — ${objective.custom}` : ""}`,
    audience.ageRange && `Audience age range: ${audience.ageRange}`,
    audience.location && `Audience location: ${audience.location}`,
    audience.interests && `Audience interests: ${audience.interests}`,
    audience.painPoints && `Audience pain points: ${audience.painPoints}`,
    audience.desiredOutcome && `Desired outcome: ${audience.desiredOutcome}`,
    `Creative style: ${style.preset}${style.custom ? ` — ${style.custom}` : ""}`,
  ]
    .filter(Boolean)
    .join("\n");
}

/**
 * Copy quality rules shared by first generation and every regeneration path.
 * Derived from browser-test findings on a coffee-subscription campaign:
 * an unsupported superlative ("best beans"), an overpromise for a modest
 * product ("never leave the house for coffee again"), an inaccurate hashtag
 * (#WFM instead of #WFH), and the same line repeated across strategy, ads,
 * social and email.
 */
const COPY_QUALITY_RULES = [
  "Copy quality rules (apply to every asset you write):",
  '- Support every claim with the brief. No superlatives ("best", "greatest", "#1"), no competitor comparisons, and no outcome promises ("never", "always", "guaranteed", life-changing results) unless the brief or saved facts state them. If the product\'s role is modest — for example a monthly subscription box — describe it plainly and specifically instead of overpromising.',
  "- Use accurate, real hashtags and abbreviations: working-from-home is #WFH, never #WFM. Never invent, mistype, or misuse a tag; omit a hashtag rather than risk an inaccurate one.",
  "- Vary hooks, openings, and sentence patterns between every asset: no two assets in this section may share a line.",
  "- Rephrase the core message in fresh words for this channel. Never copy sentences or distinctive phrases from the strategy or context verbatim — the same line must not reappear in another section.",
].join("\n");

const SHAPES: Record<SectionType, string> = {
  strategy: `{"concept":string,"audienceSummary":string,"coreMessage":string,"usp":string,"positioning":string,"angle":string}`,
  ads: `{"variations":[{"headline":string,"primaryText":string,"description":string,"cta":string}]} (exactly 3 distinct variations with different angles — each with its own headline and opening line; no two variations may share phrasing)`,
  social: `{"posts":[{"platform":"Instagram"|"TikTok"|"Facebook"|"LinkedIn","hook":string,"content":string,"hashtags":string,"notes":string}]} (exactly 4 posts, one per platform, written natively for each platform; each post needs its own distinct hook and opening — no two posts may share a line; hashtags must be accurate and real; notes = format/visual guidance)`,
  email: `{"subject":string,"previewText":string,"body":string,"cta":string} (body is multi-paragraph plain text ready to send)`,
  video: `{"duration":string,"hook":string,"visualDescription":string,"scenes":[{"timecode":string,"visual":string,"camera":string,"onScreenText":string,"voiceover":string}],"musicDirection":string,"finalCta":string} (4-6 scenes, usable as an AI video generation brief)`,
  landing: `{"heroHeadline":string,"heroSubheading":string,"heroCta":string,"problem":string,"benefits":[string],"features":[{"title":string,"description":string}],"socialProofPlaceholder":string,"faq":[{"question":string,"answer":string}],"finalCta":string} (4-6 benefits, 3-4 features, 4 FAQ entries; socialProofPlaceholder must clearly state it is a placeholder to be replaced with real proof)`,
};

const GOALS: Record<SectionType, string> = {
  strategy: "the campaign strategy",
  ads: "paid ad copy variations",
  social: "platform-native social content",
  email: "a marketing email",
  video: "a video ad concept and storyboard",
  landing: "landing page copy",
};

export function sectionPrompt(
  section: SectionType,
  brief: CampaignBrief,
  strategyContext?: unknown,
  extraContext?: string,
): string {
  return [
    `Create ${GOALS[section]} for this campaign.`,
    "",
    briefContext(brief),
    extraContext ? `\nBrand and campaign context (must be respected):\n${extraContext}` : "",
    strategyContext
      ? `\nApproved campaign strategy (stay consistent with it, but rephrase its message in your own words for this section — do not copy its sentences):\n${JSON.stringify(strategyContext)}`
      : "",
    "",
    COPY_QUALITY_RULES,
    "",
    `Return JSON with exactly this shape: ${SHAPES[section]}`,
  ].join("\n");
}

export function singleAssetPrompt(args: {
  sectionType: "ads" | "social";
  brief: CampaignBrief;
  currentAsset: AdVariation | SocialPost;
  siblingAssets: Array<AdVariation | SocialPost>;
  strategyContext?: unknown;
  extraContext?: string;
}): string {
  const isAd = args.sectionType === "ads";
  const targetLabel = isAd
    ? "one fresh paid ad variation"
    : `one fresh native ${(args.currentAsset as SocialPost).platform || "social"} post`;
  const shape = isAd
    ? `{"headline":string,"primaryText":string,"description":string,"cta":string}`
    : `{"platform":string,"hook":string,"content":string,"hashtags":string,"notes":string}`;

  return [
    `Rewrite and improve ${targetLabel} for this campaign.`,
    "Keep it coherent with the campaign strategy and brand voice, while using a fresh angle distinct from the sibling assets.",
    "The hook and opening line must differ from the current asset and every sibling asset — never reuse their exact phrasing, and never repeat a line used elsewhere in the campaign.",
    !isAd && (args.currentAsset as SocialPost).platform
      ? `Keep the platform set to "${(args.currentAsset as SocialPost).platform}" and write natively for that channel.`
      : "",
    "",
    briefContext(args.brief),
    args.extraContext
      ? `\nBrand and campaign context (must be respected):\n${args.extraContext}`
      : "",
    args.strategyContext
      ? `\nApproved campaign strategy (stay consistent with it, but rephrase its message in your own words — do not copy its sentences):\n${JSON.stringify(args.strategyContext)}`
      : "",
    `\nCurrent asset being replaced:\n${JSON.stringify(args.currentAsset)}`,
    args.siblingAssets.length
      ? `\nOther assets in this channel (stay coherent, avoid duplicating their angle or phrasing):\n${JSON.stringify(args.siblingAssets)}`
      : "",
    "",
    COPY_QUALITY_RULES,
    "",
    `Return JSON with exactly this shape: ${shape}`,
  ]
    .filter((line) => line !== "")
    .join("\n");
}
