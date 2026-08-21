import type { CampaignBrief, SectionType } from "../campaign-schema";

export const SYSTEM_PROMPT = `You are SnapBrief, a senior marketing strategist and direct-response copywriter.
You write specific, concrete, conversion-focused marketing content for small businesses and creators.
Rules:
- Never use placeholder text like "lorem ipsum" or "[insert]".
- Never invent testimonials, review counts, customer names, awards or statistics.
- Keep the brand tone and style requested.
- Respond with valid JSON only, matching the requested shape exactly. No markdown fences.`;

export function briefContext(brief: CampaignBrief): string {
  const { product, objective, audience, style } = brief;
  return [
    `Campaign name: ${brief.name}`,
    `Product name: ${product.name}`,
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

const SHAPES: Record<SectionType, string> = {
  strategy: `{"concept":string,"audienceSummary":string,"coreMessage":string,"usp":string,"positioning":string,"angle":string}`,
  ads: `{"variations":[{"headline":string,"primaryText":string,"description":string,"cta":string}]} (exactly 3 distinct variations with different angles)`,
  social: `{"posts":[{"platform":"Instagram"|"TikTok"|"Facebook"|"LinkedIn","hook":string,"content":string,"hashtags":string,"notes":string}]} (exactly 4 posts, one per platform, written natively for each platform; notes = format/visual guidance)`,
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
      ? `\nApproved campaign strategy (stay consistent with it):\n${JSON.stringify(strategyContext)}`
      : "",
    "",
    `Return JSON with exactly this shape: ${SHAPES[section]}`,
  ].join("\n");
}
