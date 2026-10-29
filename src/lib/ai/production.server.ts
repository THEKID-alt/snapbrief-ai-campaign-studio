/**
 * AI Director production layer.
 *
 * Turns the persisted campaign context into a real, structured production plan
 * (concept -> hook -> script -> storyboard -> shot list -> sound -> CTA), and
 * powers the Creative Lab (intentional variations of single creative levers),
 * the Hook Lab and every "Make it better" rewrite.
 *
 * Only final, user-facing output crosses this boundary — reasoning traces are
 * never requested and never returned.
 */

import type { z } from "zod";

import {
  aiVariationSetSchema,
  productionPlanSchema,
  type Lever,
  type PlanPart,
  type PlanTextField,
  type ProductionPlan,
} from "../production-schema";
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

const PLAN_SHAPE = `{"concept":string,"hook":string,"script":string,"storyboard":[{"scene":string,"timecode":string,"visual":string,"camera":string,"lighting":string,"onScreenText":string,"voiceover":string,"durationSeconds":number}],"shotList":[{"shot":string,"description":string,"camera":string,"movement":string,"duration":string}],"cameraDirection":string,"lighting":string,"pacing":string,"transitions":string,"productPlacement":string,"onScreenText":string,"voiceoverDirection":string,"musicDirection":string,"soundDesign":string,"finalCta":string,"assetRequirements":[{"kind":"image"|"video"|"audio","title":string,"description":string,"aspectRatio":string}]}`;

/** Full production plan for a chosen duration and aspect ratio. */
export async function buildProductionPlan(
  ctx: DirectorContext,
  args: { durationSeconds: number; aspectRatio: string; instruction?: string },
): Promise<{ plan: ProductionPlan; model: string }> {
  const { value, model } = await json(
    productionPlanSchema.omit({
      durationSeconds: true,
      aspectRatio: true,
      updatedAt: true,
      model: true,
    }),
    {
      label: "the production plan",
      temperature: 0.75,
      prompt: [
        `Act as the director of a ${args.durationSeconds}-second ${args.aspectRatio} commercial for this product.`,
        "Produce a complete, shootable production plan a real production team could execute.",
        `The storyboard and shot list durations must add up to about ${args.durationSeconds} seconds. Use 3-6 storyboard frames for short durations and up to 8 for 30 seconds.`,
        "Describe only the real product; never invent claims, awards or statistics.",
        args.instruction ? `Owner direction: ${args.instruction}` : "",
        "",
        contextBlock(ctx),
        "",
        `Return JSON with exactly this shape: ${PLAN_SHAPE}`,
      ]
        .filter(Boolean)
        .join("\n"),
    },
  );

  return {
    plan: productionPlanSchema.parse({
      ...value,
      durationSeconds: args.durationSeconds,
      aspectRatio: args.aspectRatio,
      updatedAt: new Date().toISOString(),
      model,
    }),
    model,
  };
}

/** Regenerates one genuinely supported part of an existing plan. */
export async function regeneratePlanPart(
  ctx: DirectorContext,
  args: { plan: ProductionPlan; part: PlanPart; instruction?: string },
): Promise<ProductionPlan> {
  const { plan, part, instruction } = args;
  const base = [
    `You are revising an existing ${plan.durationSeconds}-second ${plan.aspectRatio} commercial plan.`,
    instruction ? `Owner instruction: ${instruction}` : "",
    "",
    contextBlock(ctx),
    "",
    `Current plan: ${JSON.stringify(plan)}`,
    "",
  ]
    .filter(Boolean)
    .join("\n");

  if (part === "hook") {
    const { value } = await json(productionPlanSchema.pick({ hook: true }), {
      label: "the hook",
      temperature: 0.95,
      prompt: `${base}Rewrite only the opening hook so it stops the scroll in the first 2 seconds. Return JSON: {"hook":string}`,
    });
    return { ...plan, hook: value.hook, updatedAt: new Date().toISOString() };
  }

  if (part === "script") {
    const { value } = await json(productionPlanSchema.pick({ script: true }), {
      label: "the script",
      temperature: 0.85,
      prompt: `${base}Rewrite only the spoken/voiceover script. It must be deliverable inside ${plan.durationSeconds} seconds. Return JSON: {"script":string}`,
    });
    return { ...plan, script: value.script, updatedAt: new Date().toISOString() };
  }

  if (part === "storyboard") {
    const { value } = await json(productionPlanSchema.pick({ storyboard: true }), {
      label: "the storyboard",
      temperature: 0.8,
      prompt: `${base}Rebuild only the storyboard, keeping the same concept and hook. Frame durations must total about ${plan.durationSeconds} seconds. Return JSON: {"storyboard":[{"scene":string,"timecode":string,"visual":string,"camera":string,"lighting":string,"onScreenText":string,"voiceover":string,"durationSeconds":number}]}`,
    });
    return { ...plan, storyboard: value.storyboard, updatedAt: new Date().toISOString() };
  }

  if (part === "shotList") {
    const { value } = await json(productionPlanSchema.pick({ shotList: true }), {
      label: "the shot list",
      temperature: 0.7,
      prompt: `${base}Rebuild only the shot list so it matches the storyboard exactly. Return JSON: {"shotList":[{"shot":string,"description":string,"camera":string,"movement":string,"duration":string}]}`,
    });
    return { ...plan, shotList: value.shotList, updatedAt: new Date().toISOString() };
  }

  if (part === "sound") {
    const { value } = await json(
      productionPlanSchema.pick({
        voiceoverDirection: true,
        musicDirection: true,
        soundDesign: true,
      }),
      {
        label: "the sound direction",
        temperature: 0.75,
        prompt: `${base}Rewrite only the voiceover direction, music direction and sound design. Return JSON: {"voiceoverDirection":string,"musicDirection":string,"soundDesign":string}`,
      },
    );
    return { ...plan, ...value, updatedAt: new Date().toISOString() };
  }

  const { value } = await json(productionPlanSchema.pick({ finalCta: true }), {
    label: "the final CTA",
    temperature: 0.85,
    prompt: `${base}Rewrite only the final call to action. Return JSON: {"finalCta":string}`,
  });
  return { ...plan, finalCta: value.finalCta, updatedAt: new Date().toISOString() };
}

/* ---------------- Creative Lab ---------------- */

const VARIATION_SHAPE = `{"variations":[{"label":string,"hook":string,"visualDirection":string,"style":string,"cta":string,"audience":string,"message":string,"headline":string,"primaryText":string,"imagePrompt":string}],"recommended":string,"why":string}`;

export async function buildVariations(
  ctx: DirectorContext,
  args: { levers: Lever[]; count: number; instruction?: string },
): Promise<{ set: z.infer<typeof aiVariationSetSchema>; model: string }> {
  const levers = args.levers.length ? args.levers : (["hook", "message"] as Lever[]);
  const { value, model } = await json(
    aiVariationSetSchema.extend({
      variations: aiVariationSetSchema.shape.variations.length(args.count),
    }),
    {
      label: "the creative variations",
      temperature: 0.95,
      prompt: [
        `Produce ${args.count} genuinely different creative variations of this campaign.`,
        `Vary these levers deliberately and keep everything else consistent: ${levers.join(", ")}.`,
        "Each variation needs a short distinctive label, a usable headline, usable primary ad text, and a production-ready image prompt describing the real product.",
        "`recommended` must exactly match one label. `why` is your creative hypothesis — never claim measured performance or predicted metrics.",
        args.instruction ? `Owner direction: ${args.instruction}` : "",
        "",
        contextBlock(ctx),
        "",
        `Return JSON with exactly this shape: ${VARIATION_SHAPE}`,
      ]
        .filter(Boolean)
        .join("\n"),
    },
  );
  return { set: value, model };
}

/** Regenerate or improve a single variation, keeping the same shape. */
export async function reworkVariation(
  ctx: DirectorContext,
  args: {
    current: Record<string, unknown>;
    mode: "regenerate" | "improve";
    instruction?: string;
    levers: Lever[];
  },
): Promise<Record<string, unknown>> {
  const { value } = await json(aiVariationSetSchema.shape.variations.element, {
    label: "the variation",
    temperature: args.mode === "regenerate" ? 0.95 : 0.85,
    prompt: [
      args.mode === "regenerate"
        ? "Replace this creative variation with a fresh, meaningfully different take on the same campaign."
        : "Improve this creative variation: sharper, more specific, more persuasive. Keep the same intent.",
      args.levers.length ? `The levers being explored are: ${args.levers.join(", ")}.` : "",
      args.instruction ? `Owner instruction: ${args.instruction}` : "",
      "",
      contextBlock(ctx),
      "",
      `Current variation: ${JSON.stringify(args.current)}`,
      "",
      `Return JSON with exactly this shape: ${VARIATION_SHAPE.replace('{"variations":[', "").replace('],"recommended":string,"why":string}', "")}`,
    ]
      .filter(Boolean)
      .join("\n"),
  });
  return value as Record<string, unknown>;
}

/** Generic "Make it better" rewrite for a single free-text creative field. */
export async function improveText(
  ctx: DirectorContext,
  args: { label: string; current: string; instruction: string },
): Promise<string> {
  const provider = requireTextProvider();
  const raw = await provider.completeJson({
    system: DIRECTOR_SYSTEM,
    temperature: 0.85,
    prompt: [
      `Rewrite the ${args.label} below following the owner instruction. Keep it the same kind of content and the same product truth.`,
      `Owner instruction: ${args.instruction}`,
      "",
      contextBlock(ctx),
      "",
      `Current ${args.label}: ${args.current}`,
      "",
      `Return JSON: {"text":string}`,
    ].join("\n"),
  });
  const text = (raw as { text?: string } | null)?.text;
  if (!text || !text.trim())
    throw new AiError("malformed", "The AI did not return rewritten copy.");
  return text.trim();
}

/**
 * Suggest an improved value for ONE text field of the plan. Returns the
 * suggestion only; the caller decides whether to apply it.
 */
export async function improvePlanField(
  ctx: DirectorContext,
  args: {
    plan: ProductionPlan;
    field: PlanTextField;
    currentValue: string;
    instruction?: string;
  },
): Promise<{ suggestion: string; model: string }> {
  const { plan, field, currentValue, instruction } = args;
  const { z: zod } = await import("zod");
  const schema = zod.object({ suggestion: zod.string().trim().min(1) });
  const { value, model } = await json(schema, {
    label: `the ${field} field`,
    temperature: 0.8,
    prompt: [
      `You are improving one field of an existing ${plan.durationSeconds}-second ${plan.aspectRatio} commercial plan.`,
      instruction ? `Owner instruction: ${instruction}` : "",
      "",
      contextBlock(ctx),
      "",
      `Full plan for reference: ${JSON.stringify({ ...plan, [field]: currentValue })}`,
      "",
      `Field to improve: "${field}"`,
      `Current value: ${JSON.stringify(currentValue)}`,
      "",
      `Rewrite only this field so it is sharper, more specific and more effective, staying consistent with the rest of the plan and the brand. Keep a similar length unless the owner instruction says otherwise. Return JSON: {"suggestion":string}`,
    ].join("\n"),
  });
  return { suggestion: value.suggestion, model };
}
