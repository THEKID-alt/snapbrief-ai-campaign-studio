/**
 * Platform adaptation, cross-platform consistency and campaign health.
 *
 * Every call goes through the shared Gemini/MarketingDirector transport and the
 * result is validated before it leaves this module. No output is invented when
 * a provider is missing — `requireTextProvider()` throws instead.
 */

import type { z } from "zod";

import {
  aiAdaptationSchema,
  consistencyCheckSchema,
  healthSchema,
  PLATFORM_BRIEFS,
  PLATFORM_LABELS,
  type PlatformAdaptation,
  type PlatformId,
} from "../platform-schema";
import { AiError, requireTextProvider } from "./gemini.server";
import { contextBlock, DIRECTOR_SYSTEM, type DirectorContext } from "./director.server";

async function json<S extends z.ZodTypeAny>(
  schema: S,
  args: { label: string; prompt: string; temperature?: number },
): Promise<{ value: z.infer<S>; model: string }> {
  const provider = requireTextProvider();
  let issue = "";
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const raw = await provider.completeJson({
      system: DIRECTOR_SYSTEM,
      temperature: args.temperature ?? 0.7,
      prompt:
        attempt === 0
          ? args.prompt
          : `${args.prompt}\n\nYour previous answer did not match the required JSON shape (${issue}). Return corrected JSON only.`,
    });
    const parsed = schema.safeParse(raw);
    if (parsed.success) return { value: parsed.data, model: provider.model };
    issue = parsed.error.issues
      .slice(0, 4)
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join("; ");
  }
  throw new AiError("malformed", `The AI returned an unexpected shape for ${args.label}.`);
}

const ADAPTATION_SHAPE = `{"format":string,"tone":string,"headline":string,"body":string,"cta":string,"hashtags":[string],"notes":string}`;

/** Adapts the campaign for one platform — real reformatting, not duplicated text. */
export async function adaptForPlatform(
  ctx: DirectorContext,
  args: { platform: PlatformId; instruction?: string; sections?: unknown },
): Promise<{ adaptation: Omit<PlatformAdaptation, "platform" | "edited">; model: string }> {
  const { value, model } = await json(aiAdaptationSchema, {
    label: `the ${PLATFORM_LABELS[args.platform]} adaptation`,
    temperature: 0.8,
    prompt: [
      `Adapt this one campaign for ${PLATFORM_LABELS[args.platform]}.`,
      `Platform requirements: ${PLATFORM_BRIEFS[args.platform]}`,
      "Rewrite for the platform's native format, length and tone — never paste the same copy across platforms.",
      "Keep the product truth, core message, brand voice and offer identical. Only format, length, rhythm and register may change.",
      args.platform === "email" || args.platform === "landing"
        ? "`headline` is the subject line or page headline. Put the structured body in `body` using short labelled lines."
        : "`headline` is the scroll-stopping first line.",
      "`hashtags` must be empty for email and landing page.",
      "`notes` explains in one sentence what you changed for this platform.",
      args.instruction ? `Owner instruction: ${args.instruction}` : "",
      "",
      contextBlock(ctx),
      args.sections
        ? `\nExisting campaign copy to stay consistent with: ${JSON.stringify(args.sections).slice(0, 6000)}`
        : "",
      "",
      `Return JSON with exactly this shape: ${ADAPTATION_SHAPE}`,
    ]
      .filter(Boolean)
      .join("\n"),
  });

  return {
    adaptation: {
      format: value.format,
      tone: value.tone,
      headline: value.headline,
      body: value.body,
      cta: value.cta,
      hashtags: args.platform === "email" || args.platform === "landing" ? [] : value.hashtags,
      notes: value.notes,
      model,
      updatedAt: new Date().toISOString(),
    },
    model,
  };
}

/** Improves one existing adaptation in place ("Make it better" / fix consistency). */
export async function improveAdaptation(
  ctx: DirectorContext,
  args: { current: PlatformAdaptation; instruction: string },
): Promise<{ adaptation: Omit<PlatformAdaptation, "platform" | "edited">; model: string }> {
  const platform = args.current.platform;
  const { value, model } = await json(aiAdaptationSchema, {
    label: `the ${PLATFORM_LABELS[platform]} adaptation`,
    temperature: 0.8,
    prompt: [
      `Improve this ${PLATFORM_LABELS[platform]} adaptation. Keep the platform format, the product truth and the campaign strategy.`,
      `Platform requirements: ${PLATFORM_BRIEFS[platform]}`,
      `Owner instruction: ${args.instruction}`,
      "",
      contextBlock(ctx),
      "",
      `Current adaptation: ${JSON.stringify(args.current)}`,
      "",
      `Return JSON with exactly this shape: ${ADAPTATION_SHAPE}`,
    ].join("\n"),
  });
  return {
    adaptation: {
      format: value.format,
      tone: value.tone,
      headline: value.headline,
      body: value.body,
      cta: value.cta,
      hashtags: platform === "email" || platform === "landing" ? [] : value.hashtags,
      notes: value.notes,
      model,
      updatedAt: new Date().toISOString(),
    },
    model,
  };
}

const CONSISTENCY_SHAPE = `{"score":number,"summary":string,"scores":{"brandIdentity":number,"coreMessage":number,"cta":number,"productTruth":number,"creativeSystem":number},"dimensionNotes":{"brandIdentity":string,"coreMessage":string,"cta":string,"productTruth":string,"creativeSystem":string},"issues":[{"dimension":"brandIdentity"|"coreMessage"|"cta"|"productTruth"|"creativeSystem","platform":string,"severity":"high"|"medium"|"low","problem":string,"fix":string,"intentional":boolean}],"intentionalDifferences":[string]}`;

/** Cross-platform consistency audit across the stored adaptations. */
export async function checkConsistency(
  ctx: DirectorContext,
  args: { adaptations: PlatformAdaptation[] },
): Promise<{ check: z.infer<typeof consistencyCheckSchema>; model: string }> {
  const { value, model } = await json(
    consistencyCheckSchema.omit({ platformsChecked: true, model: true, updatedAt: true }),
    {
      label: "the consistency check",
      temperature: 0.4,
      prompt: [
        "Audit these platform adaptations of one campaign for cross-platform consistency.",
        "Compare the actual adaptations against the campaign's brand kit, customer persona/audience, product truth, and core strategy.",
        "Judge brand identity (voice, words, personality), core message, call to action, product truth (no contradictions or invented claims) and creative system (visual/verbal system).",
        "In `dimensionNotes`, write one concise, evidence-based sentence per dimension referencing actual copy or gaps you observed.",
        "Platform-native differences in length, format, register and rhythm are correct and expected: list those under `intentionalDifferences` and set `intentional` true if you still report them.",
        "Only report a real issue you can point at in the copy. If everything is consistent, return an empty `issues` array.",
        "All scores are 0-100. `score` is the overall consistency score. Never invent or estimate performance metrics (CTR, conversion rate, ROAS, reach).",
        "",
        contextBlock(ctx),
        "",
        `Adaptations: ${JSON.stringify(args.adaptations).slice(0, 12000)}`,
        "",
        `Return JSON with exactly this shape: ${CONSISTENCY_SHAPE}`,
      ].join("\n"),
    },
  );

  return {
    check: consistencyCheckSchema.parse({
      ...value,
      platformsChecked: args.adaptations.map((a) => a.platform),
      model,
      updatedAt: new Date().toISOString(),
    }),
    model,
  };
}

const HEALTH_SHAPE = `{"score":number,"summary":string,"dimensions":{"clarity":number,"persuasion":number,"consistency":number,"quality":number,"ctaStrength":number,"completeness":number},"dimensionNotes":{"clarity":string,"persuasion":string,"consistency":string,"quality":string,"ctaStrength":string,"completeness":string},"strengths":[string],"weaknesses":[string],"recommendations":[{"title":string,"detail":string,"priority":"high"|"medium"|"low","target":string}],"warnings":[string]}`;

/** Campaign health review across clarity, persuasion, consistency, quality, CTA, completeness. */
export async function reviewHealth(
  ctx: DirectorContext,
  args: {
    sections: Array<{ type: string; content: unknown; isDemo: boolean }>;
    assets: Array<{ kind: string; name: string; status: string }>;
    adaptations: PlatformAdaptation[];
    hasPlan: boolean;
  },
): Promise<{ health: z.infer<typeof healthSchema>; model: string }> {
  const { value, model } = await json(
    healthSchema.omit({ demoData: true, sectionsReviewed: true, model: true, createdAt: true }),
    {
      label: "the campaign health review",
      temperature: 0.35,
      prompt: [
        "Review the real state of this campaign as a demanding marketing director.",
        "Evaluate the actual campaign sections, adaptations, and assets against the supplied brand kit, audience/persona, product facts, and campaign objective.",
        "Score clarity, persuasion, consistency, quality, CTA strength and completeness from 0-100, then give an overall `score`.",
        "In `dimensionNotes`, write one concrete sentence per dimension explaining the score based on actual copy and any misalignment between brand, audience, product, and messaging.",
        "`warnings` lists factual risks: unsupported claims, missing product truth, contradictions, placeholder or demo-looking content, missing assets. Empty array when there are none.",
        "`recommendations[].target` should name a campaign section when it applies (strategy, ads, social, email, video, landing) — otherwise leave it empty.",
        "Never estimate or fabricate performance metrics (CTR, conversion rate, ROAS, reach, impressions, revenue). Judge only the actual content in front of you.",
        "Recommendations are creative hypotheses to try, not measured results.",
        "",
        contextBlock(ctx),
        "",
        `Sections: ${JSON.stringify(args.sections).slice(0, 14000)}`,
        `Media assets: ${JSON.stringify(args.assets)}`,
        `Platform adaptations: ${JSON.stringify(args.adaptations).slice(0, 8000)}`,
        `Production plan present: ${args.hasPlan ? "yes" : "no"}`,
        "",
        `Return JSON with exactly this shape: ${HEALTH_SHAPE}`,
      ].join("\n"),
    },
  );

  return {
    health: healthSchema.parse({
      ...value,
      demoData: args.sections.some((s) => s.isDemo),
      sectionsReviewed: args.sections.length,
      model,
      createdAt: new Date().toISOString(),
    }),
    model,
  };
}
