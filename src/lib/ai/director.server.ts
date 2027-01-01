/**
 * MarketingDirector — the orchestration layer.
 *
 * Every stage of the marketing pipeline is a single, validated call:
 * understand the product -> ask what is missing -> build the persona ->
 * write the campaign brief (with creative bible + asset plan) -> find the best
 * angle -> analyse competitors -> review the finished campaign -> interpret
 * natural-language edit requests.
 *
 * Only final, user-facing output crosses this boundary. Reasoning traces are
 * never requested and never returned.
 */

import { z } from "zod";

import {
  anglesSchema,
  brandKitSchema,
  campaignBriefDocSchema,
  clarifyingQuestionsSchema,
  competitorAnalysisSchema,
  directorEditSchema,
  personaSchema,
  productIntelligenceSchema,
  reviewSchema,
  type Angles,
  type BrandKit,
  type CampaignBriefDoc,
  type ClarifyingQuestions,
  type CompetitorAnalysis,
  type DirectorEdit,
  type Persona,
  type ProductIntelligence,
  type CampaignReview,
} from "../intelligence-schema";
import { sectionSchemas, type SectionType } from "../campaign-schema";
import { AiError, requireTextProvider, type ImagePart } from "./gemini.server";

export const DIRECTOR_SYSTEM = `You are the Marketing Director of SnapBrief, an AI marketing department for small businesses and creators.
You think like a senior brand strategist, direct-response copywriter and creative director combined.

Hard rules:
- Output valid JSON only, matching the requested shape exactly. No markdown fences, no commentary, no explanation of your reasoning process.
- Never invent testimonials, review counts, customer names, awards, statistics, press mentions or research facts.
- If something is unknown, say it is an assumption or leave it out. Never present a guess as researched fact.
- Be specific and concrete. No filler, no "lorem ipsum", no "[insert here]".
- Respect the product truth: never describe features, materials, colours or claims the input does not support.`;

export type DirectorContext = {
  campaignName: string;
  product: Record<string, unknown>;
  objective: Record<string, unknown>;
  audience: Record<string, unknown>;
  style: Record<string, unknown>;
  productUrl?: string | null;
  extraNotes?: string | null;
  intelligence?: unknown;
  persona?: unknown;
  brief?: unknown;
  creativeBible?: unknown;
  brandKit?: unknown;
  businessTwinContext?: string;
  campaignMemoryContext?: string;
  answers?: Record<string, string>;
};

function block(label: string, value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value.trim() ? `${label}: ${value.trim()}` : "";
  const json = JSON.stringify(value);
  return json && json !== "{}" && json !== "[]" ? `${label}: ${json}` : "";
}

/** The single source of product/brand truth handed to every generation call. */
export function contextBlock(ctx: DirectorContext): string {
  return [
    block("Campaign name", ctx.campaignName),
    block("Product", ctx.product),
    block("Product page URL", ctx.productUrl ?? ""),
    block("Extra notes from the owner", ctx.extraNotes ?? ""),
    block("Objective", ctx.objective),
    block("Audience input", ctx.audience),
    block("Creative style", ctx.style),
    block("Owner answers to clarifying questions", ctx.answers),
    block("Brand kit (persistent brand truth — always respect)", ctx.brandKit),
    ctx.businessTwinContext?.trim() ? ctx.businessTwinContext.trim() : "",
    ctx.campaignMemoryContext?.trim() ? ctx.campaignMemoryContext.trim() : "",
    block("Product intelligence", ctx.intelligence),
    block("Customer persona", ctx.persona),
    block("Approved campaign brief", ctx.brief),
    block("Creative bible (visual + verbal rules — always respect)", ctx.creativeBible),
  ]
    .filter(Boolean)
    .join("\n\n");
}

async function stage<S extends z.ZodTypeAny>(
  schema: S,
  args: { prompt: string; images?: ImagePart[]; temperature?: number; label: string },
): Promise<{ value: z.output<S>; model: string; provider: string }> {
  const provider = requireTextProvider();
  let lastIssue = "";

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const raw = await provider.completeJson({
      system: DIRECTOR_SYSTEM,
      prompt:
        attempt === 0
          ? args.prompt
          : `${args.prompt}\n\nYour previous answer did not match the required JSON shape (${lastIssue}). Return corrected JSON only.`,
      ...(args.images ? { images: args.images } : {}),
      ...(args.temperature !== undefined ? { temperature: args.temperature } : {}),
    });
    const parsed = schema.safeParse(raw);
    if (parsed.success) {
      return { value: parsed.data, model: provider.model, provider: provider.id };
    }
    lastIssue = parsed.error.issues
      .slice(0, 4)
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join("; ");
  }

  throw new AiError("malformed", `The AI returned an unexpected shape for ${args.label}.`);
}

const SHAPES = {
  intelligence: `{"summary":string,"category":string,"appearance":string,"features":string[],"benefits":string[],"emotionalBenefits":string[],"useCases":string[],"likelyAudience":string[],"differentiators":string[],"objections":string[],"weaknesses":string[],"sellingPoints":string[],"opportunities":string[],"uncertainties":string[],"imagesAnalysed":number}`,
  questions: `{"needsMoreInfo":boolean,"questions":[{"id":string,"question":string,"why":string,"options":string[]}]}`,
  persona: `{"name":string,"demographics":string,"lifestyle":string,"goals":string[],"problems":string[],"motivations":string[],"buyingTriggers":string[],"objections":string[],"desiredOutcomes":string[],"whereTheySpendTime":string[]}`,
  brief: `{"concept":string,"targetAudience":string,"positioning":string,"coreMessage":string,"usp":string,"angle":string,"creativeDirection":string,"tone":string,"cta":string,"recommendedChannels":string[],"recommendedAssets":string[],"creativeBible":{"productIdentity":string,"brandIdentity":string,"visualStyle":string,"colorDirection":string,"photographyStyle":string,"typographyPreference":string,"tone":string,"coreMessage":string,"cta":string,"wordsToUse":string[],"wordsToAvoid":string[]},"assetPlan":{"reasoning":string,"items":[{"kind":"image"|"video"|"audio","purpose":string,"title":string,"description":string,"prompt":string,"aspectRatio":string,"priority":number}]}}`,
  angles: `{"angles":[{"title":string,"rationale":string,"headlineExample":string,"bestFor":string,"strength":number}],"recommended":string,"why":string}`,
  competitors: `{"researched":boolean,"competitors":[{"name":string,"positioning":string,"messaging":string,"visualDirection":string,"pricing":string,"presentation":string,"evidence":"researched"|"hypothesis"}],"yourBrand":{"positioning":string,"messaging":string,"visualDirection":string},"opportunities":string[],"messagingGaps":string[],"differentiation":string[]}`,
  review: `{"score":number,"summary":string,"strengths":string[],"weaknesses":string[],"recommendations":[{"title":string,"detail":string,"priority":"high"|"medium"|"low","action":"generate_section"|"regenerate_section"|"generate_image"|"generate_video"|"generate_voiceover"|"edit_brief"|"review"|"none","target":string}]}`,
  edit: `{"explanation":string,"intent":string,"sectionsToRegenerate":string[],"creativeBibleUpdates":object,"briefUpdates":object,"newAssets":[{"kind":"image"|"video"|"audio","purpose":string,"title":string,"description":string,"prompt":string,"aspectRatio":string,"priority":number}]}`,
  brandKit: `{"brandName":string,"colors":string[],"typography":string,"description":string,"tone":string,"audience":string,"visualStyle":string,"cta":string,"language":string,"wordsToUse":string[],"wordsToAvoid":string[]}`,
} as const;

/* ------------------------------------------------------------------ */
/* Stage 1 — Product intelligence                                      */
/* ------------------------------------------------------------------ */

export async function analyseProduct(
  ctx: DirectorContext,
  images: ImagePart[],
): Promise<{ value: ProductIntelligence; model: string }> {
  const result = await stage(productIntelligenceSchema, {
    label: "product intelligence",
    temperature: 0.4,
    ...(images.length ? { images } : {}),
    prompt: [
      "Analyse this product as a marketing director preparing a campaign.",
      images.length
        ? `${images.length} product image(s) are attached — describe what is genuinely visible (materials, colours, form, styling, context) and set imagesAnalysed to ${images.length}.`
        : "No product images were supplied — set imagesAnalysed to 0 and do not describe appearance you cannot know.",
      "",
      contextBlock(ctx),
      "",
      "List anything you are unsure about in `uncertainties`. Never invent specifications.",
      `Return JSON with exactly this shape: ${SHAPES.intelligence}`,
    ].join("\n"),
  });
  return { value: result.value, model: result.model };
}

/* Stage 2 — Clarifying questions */
export async function clarifyingQuestions(ctx: DirectorContext): Promise<ClarifyingQuestions> {
  const result = await stage(clarifyingQuestionsSchema, {
    label: "clarifying questions",
    temperature: 0.3,
    prompt: [
      "Decide whether you have enough information to build an excellent campaign.",
      "Ask at most 5 short questions that would most improve the campaign. Give 2-5 suggested options per question where a shortlist makes sense.",
      "If the information is already sufficient, set needsMoreInfo to false and return an empty questions array.",
      "",
      contextBlock(ctx),
      "",
      `Return JSON with exactly this shape: ${SHAPES.questions}`,
    ].join("\n"),
  });
  return result.value;
}

/* Stage 3 — Persona */
export async function buildPersona(ctx: DirectorContext): Promise<Persona> {
  const result = await stage(personaSchema, {
    label: "the customer persona",
    temperature: 0.6,
    prompt: [
      "Create the single most valuable customer persona for this product. Give them a realistic first-name label (not a real identifiable person).",
      "",
      contextBlock(ctx),
      "",
      `Return JSON with exactly this shape: ${SHAPES.persona}`,
    ].join("\n"),
  });
  return result.value;
}

/* Stage 4 — Campaign brief, creative bible and asset plan */
export async function buildBrief(ctx: DirectorContext): Promise<CampaignBriefDoc> {
  const result = await stage(campaignBriefDocSchema, {
    label: "the campaign brief",
    temperature: 0.7,
    prompt: [
      "Write the campaign brief a client would approve before any production starts.",
      "Also produce the creative bible (the visual and verbal rules every later asset must follow) and an asset plan.",
      "The asset plan must only contain assets that genuinely help this objective: hero image, lifestyle images, social images, a short video, a voiceover. 4-8 items, priority 1 = do first.",
      "Each asset prompt must be a complete, production-ready generation prompt that describes the real product accurately.",
      "",
      contextBlock(ctx),
      "",
      `Return JSON with exactly this shape: ${SHAPES.brief}`,
    ].join("\n"),
  });
  return result.value;
}

/* Stage 5 — Best marketing angle */
export async function findAngles(ctx: DirectorContext): Promise<Angles> {
  const result = await stage(anglesSchema, {
    label: "marketing angles",
    temperature: 0.8,
    prompt: [
      "Produce 5 genuinely different marketing angles for this product (e.g. problem/solution, transformation, identity, status, ease, fear-of-missing, expert authority).",
      "`strength` is your 0-100 confidence that the angle will convert this audience. `recommended` must exactly match one angle title.",
      "",
      contextBlock(ctx),
      "",
      `Return JSON with exactly this shape: ${SHAPES.angles}`,
    ].join("\n"),
  });
  return result.value;
}

/* Stage 6 — Competitor intelligence */
export async function analyseCompetitors(
  ctx: DirectorContext,
  input: { competitors: string[]; research: Array<{ source: string; text: string }> },
): Promise<CompetitorAnalysis> {
  const researched = input.research.length > 0;
  const result = await stage(competitorAnalysisSchema, {
    label: "the competitor analysis",
    temperature: 0.5,
    prompt: [
      researched
        ? 'Analyse the competitors using the RESEARCHED SOURCE TEXT below. Mark every claim that comes from the source text as evidence:"researched".'
        : 'No live research provider is configured, so you have no source material. Every competitor claim must be marked evidence:"hypothesis" and phrased as a likely pattern, never as fact. Set researched to false.',
      input.competitors.length
        ? `Competitors named by the user: ${input.competitors.join(", ")}`
        : "The user named no competitors — reason about the likely competitive set for this category instead.",
      "",
      contextBlock(ctx),
      researched
        ? `\nRESEARCHED SOURCE TEXT:\n${input.research
            .map((r) => `--- ${r.source} ---\n${r.text.slice(0, 6000)}`)
            .join("\n\n")}`
        : "",
      "",
      `Set researched to ${researched}. Return JSON with exactly this shape: ${SHAPES.competitors}`,
    ].join("\n"),
  });
  return { ...result.value, researched };
}

/* Stage 7 — Campaign review and recommendations */
export async function reviewCampaign(
  ctx: DirectorContext,
  state: {
    sections: Array<{ type: string; content: unknown }>;
    assets: Array<{ kind: string; name: string; status: string }>;
  },
): Promise<CampaignReview> {
  const result = await stage(reviewSchema, {
    label: "the campaign review",
    temperature: 0.4,
    prompt: [
      "Review this campaign the way a demanding creative director would. Score it 0-100 and be honest about weaknesses.",
      "Every recommendation must be actionable and reference a real part of this campaign. `target` is the section type or asset purpose it applies to.",
      "",
      contextBlock(ctx),
      "",
      `Generated sections:\n${JSON.stringify(state.sections).slice(0, 12000)}`,
      `Produced media assets:\n${JSON.stringify(state.assets)}`,
      "",
      `Return JSON with exactly this shape: ${SHAPES.review}`,
    ].join("\n"),
  });
  return result.value;
}

/* Stage 8 — Natural-language campaign control ("Ask SnapBrief") */
export async function interpretEdit(
  ctx: DirectorContext,
  args: {
    instruction: string;
    availableSections: readonly string[];
    assets: Array<{ purpose: string; kind: string }>;
  },
): Promise<DirectorEdit> {
  const result = await stage(directorEditSchema, {
    label: "the requested change",
    temperature: 0.5,
    prompt: [
      `The campaign owner asked: "${args.instruction}"`,
      "Decide what must actually change. Update the creative bible and/or brief only where the request requires it, and list which sections must be regenerated to reflect the change.",
      `Valid section names: ${args.availableSections.join(", ")}. Only use these.`,
      "Add newAssets only if the request clearly asks for new media.",
      "`explanation` is one or two plain sentences for the owner describing what you changed — no reasoning steps, no lists of your thinking.",
      "",
      contextBlock(ctx),
      `Existing media assets: ${JSON.stringify(args.assets)}`,
      "",
      `Return JSON with exactly this shape: ${SHAPES.edit}`,
    ].join("\n"),
  });
  return result.value;
}

/* Improve a single generated section in place ("Make it better") */
export async function improveSection(
  ctx: DirectorContext,
  args: { sectionType: SectionType; current: unknown; instruction?: string },
): Promise<unknown> {
  const schema = sectionSchemas[args.sectionType];
  const result = await stage(schema, {
    label: `the ${args.sectionType} section`,
    temperature: 0.8,
    prompt: [
      `Improve the ${args.sectionType} section below. Keep the same JSON shape and the same product truth, but make it sharper, more specific and more persuasive.`,
      args.instruction ? `Owner instruction: ${args.instruction}` : "",
      "",
      contextBlock(ctx),
      "",
      `Current content:\n${JSON.stringify(args.current)}`,
      "",
      "Return the improved content as JSON in exactly the same shape.",
    ]
      .filter(Boolean)
      .join("\n"),
  });
  return result.value;
}

/* Hook Lab — many short hooks for one channel */
const hooksResponseSchema = z.object({
  hooks: z
    .array(
      z.object({
        hook: z.string().min(1).max(200),
        why: z.string().optional(),
        style: z.string().optional(),
      }),
    )
    .min(1),
});

export async function generateHooks(
  ctx: DirectorContext,
  args: { channel: string; count: number },
): Promise<Array<{ hook: string; why: string; style: string }>> {
  const provider = requireTextProvider();
  let lastIssue = "";

  for (let attempt = 0; attempt < 2; attempt++) {
    const raw = await provider.completeJson({
      system: DIRECTOR_SYSTEM,
      temperature: 0.95,
      prompt:
        attempt === 0
          ? [
              `Write ${args.count} scroll-stopping opening hooks for ${args.channel}.`,
              "Each must be under 15 words, use a different psychological mechanism, and be usable verbatim.",
              "",
              contextBlock(ctx),
              "",
              `Return JSON: {"hooks":[{"hook":string,"why":string,"style":string}]}`,
            ].join("\n")
          : [
              `Write ${args.count} scroll-stopping opening hooks for ${args.channel}.`,
              "Each must be under 15 words, use a different psychological mechanism, and be usable verbatim.",
              "",
              contextBlock(ctx),
              "",
              `Your previous answer did not match the required JSON shape (${lastIssue}). Return corrected JSON only.`,
              `Return JSON: {"hooks":[{"hook":string,"why":string,"style":string}]}`,
            ].join("\n"),
    });
    const parsed = hooksResponseSchema.safeParse(raw);
    if (parsed.success) {
      return parsed.data.hooks.map((h) => ({
        hook: h.hook.trim(),
        why: h.why ?? "",
        style: h.style ?? "",
      }));
    }
    lastIssue = parsed.error.issues
      .slice(0, 4)
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join("; ");
  }

  throw new AiError("malformed", "The AI did not return valid hooks after retry.");
}

/* Derive a brand kit from a website/description (Brand Kit assistant) */
export async function deriveBrandKit(input: {
  description: string;
  website?: string;
}): Promise<BrandKit> {
  const result = await stage(brandKitSchema.omit({ logoPath: true }), {
    label: "the brand kit",
    temperature: 0.5,
    prompt: [
      "Turn this brand information into a reusable brand kit. Colours must be hex values. Do not invent a brand name that was not implied.",
      "",
      block("Brand description", input.description),
      block("Website", input.website ?? ""),
      "",
      `Return JSON with exactly this shape: ${SHAPES.brandKit}`,
    ]
      .filter(Boolean)
      .join("\n"),
  });
  return brandKitSchema.parse({ ...result.value, logoPath: "" });
}

/** Build a single production-ready media prompt from campaign context. */
export async function writeMediaPrompt(
  ctx: DirectorContext,
  args: { kind: "image" | "video" | "audio"; purpose: string; extra?: string },
): Promise<string> {
  const provider = requireTextProvider();
  const raw = await provider.completeJson({
    system: DIRECTOR_SYSTEM,
    temperature: 0.7,
    prompt: [
      `Write one production-ready ${args.kind} generation prompt for this purpose: ${args.purpose}.`,
      args.extra ? `Additional direction: ${args.extra}` : "",
      "It must describe the real product accurately and follow the creative bible. No brand names you were not given.",
      "",
      contextBlock(ctx),
      "",
      `Return JSON: {"prompt":string}`,
    ]
      .filter(Boolean)
      .join("\n"),
  });
  const prompt = (raw as { prompt?: string } | null)?.prompt;
  if (!prompt || !prompt.trim())
    throw new AiError("malformed", "The AI did not return a usable prompt.");
  return prompt.trim();
}
