import { z } from "zod";

/**
 * Schemas for the AI Director production plan, the Creative Lab variations and
 * the Hook Lab. Everything the AI returns is validated here before it is
 * persisted on the campaign row, so the UI never renders raw model output.
 */

export const DURATIONS = [6, 10, 15, 30] as const;
export const ASPECT_RATIOS = ["16:9", "9:16", "1:1"] as const;

export type PlanDuration = (typeof DURATIONS)[number];
export type PlanAspectRatio = (typeof ASPECT_RATIOS)[number];

export const storyboardFrameSchema = z.object({
  scene: z.string().default(""),
  timecode: z.string().default(""),
  visual: z.string().default(""),
  camera: z.string().default(""),
  lighting: z.string().default(""),
  onScreenText: z.string().default(""),
  voiceover: z.string().default(""),
  durationSeconds: z.number().nonnegative().default(0),
});
export type StoryboardFrame = z.infer<typeof storyboardFrameSchema>;

export const shotSchema = z.object({
  shot: z.string().default(""),
  description: z.string().default(""),
  camera: z.string().default(""),
  movement: z.string().default(""),
  duration: z.string().default(""),
});
export type Shot = z.infer<typeof shotSchema>;

export const planAssetRequirementSchema = z.object({
  kind: z.enum(["image", "video", "audio"]).default("image"),
  title: z.string().default(""),
  description: z.string().default(""),
  aspectRatio: z.string().default("16:9"),
});

export const productionPlanSchema = z.object({
  concept: z.string().default(""),
  hook: z.string().default(""),
  script: z.string().default(""),
  storyboard: z.array(storyboardFrameSchema).default([]),
  shotList: z.array(shotSchema).default([]),
  cameraDirection: z.string().default(""),
  lighting: z.string().default(""),
  pacing: z.string().default(""),
  transitions: z.string().default(""),
  productPlacement: z.string().default(""),
  onScreenText: z.string().default(""),
  voiceoverDirection: z.string().default(""),
  musicDirection: z.string().default(""),
  soundDesign: z.string().default(""),
  finalCta: z.string().default(""),
  durationSeconds: z.number().default(15),
  aspectRatio: z.string().default("16:9"),
  assetRequirements: z.array(planAssetRequirementSchema).default([]),
  updatedAt: z.string().default(""),
  model: z.string().default(""),
});
export type ProductionPlan = z.infer<typeof productionPlanSchema>;

/** Parts of the plan that can be regenerated on their own. */
export const PLAN_PARTS = ["hook", "script", "storyboard", "shotList", "sound", "cta"] as const;
export type PlanPart = (typeof PLAN_PARTS)[number];

export const PLAN_PART_LABELS: Record<PlanPart, string> = {
  hook: "Hook",
  script: "Script",
  storyboard: "Storyboard",
  shotList: "Shot list",
  sound: "Voiceover, music & sound",
  cta: "Final CTA",
};

/** Single text fields of the plan that support a per-field "Make it better". */
export const PLAN_TEXT_FIELDS = [
  "concept",
  "hook",
  "script",
  "cameraDirection",
  "lighting",
  "pacing",
  "transitions",
  "productPlacement",
  "onScreenText",
  "voiceoverDirection",
  "musicDirection",
  "soundDesign",
  "finalCta",
] as const;
export type PlanTextField = (typeof PLAN_TEXT_FIELDS)[number];
export const planTextFieldSchema = z.enum(PLAN_TEXT_FIELDS);

/* ---------------- Creative Lab ---------------- */

export const LEVERS = ["hook", "visualDirection", "style", "cta", "audience", "message"] as const;
export type Lever = (typeof LEVERS)[number];

export const LEVER_LABELS: Record<Lever, string> = {
  hook: "Hook",
  visualDirection: "Visual direction",
  style: "Style",
  cta: "CTA",
  audience: "Audience",
  message: "Message",
};

export const variationSchema = z.object({
  id: z.string(),
  label: z.string().default(""),
  hook: z.string().default(""),
  visualDirection: z.string().default(""),
  style: z.string().default(""),
  cta: z.string().default(""),
  audience: z.string().default(""),
  message: z.string().default(""),
  headline: z.string().default(""),
  primaryText: z.string().default(""),
  imagePrompt: z.string().default(""),
  /** AI creative hypothesis only — never a measured performance claim. */
  recommendationNote: z.string().default(""),
  createdAt: z.string().default(""),
});
export type Variation = z.infer<typeof variationSchema>;

export const variationsSchema = z.object({
  items: z.array(variationSchema).default([]),
  varied: z.array(z.string()).default([]),
  recommendedId: z.string().default(""),
  recommendationWhy: z.string().default(""),
  model: z.string().default(""),
  updatedAt: z.string().default(""),
});
export type Variations = z.infer<typeof variationsSchema>;

/* Model-facing shape (no ids — the server assigns them). */
export const aiVariationSchema = z.object({
  label: z.string().default(""),
  hook: z.string().default(""),
  visualDirection: z.string().default(""),
  style: z.string().default(""),
  cta: z.string().default(""),
  audience: z.string().default(""),
  message: z.string().default(""),
  headline: z.string().default(""),
  primaryText: z.string().default(""),
  imagePrompt: z.string().default(""),
});

export const variationCountSchema = z.number().int().min(4).max(10);
export const VARIATION_COUNT_MIN = 4;
export const VARIATION_COUNT_MAX = 10;

type RequiredVariationField = "label" | "hook" | "headline" | "primaryText" | "cta";

const REQUIRED_VARIATION_FIELDS: Array<[RequiredVariationField, string]> = [
  ["label", "Label"],
  ["hook", "Hook"],
  ["headline", "Headline"],
  ["primaryText", "Primary text"],
  ["cta", "CTA"],
];

function normKey(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

/** Validates one variation has the required non-empty copy fields. */
export function validateVariationFields(
  variation: Pick<Variation, "label" | "hook" | "headline" | "primaryText" | "cta">,
): string[] {
  const missing: string[] = [];
  for (const [key, label] of REQUIRED_VARIATION_FIELDS) {
    if (!String(variation[key] ?? "").trim()) missing.push(label);
  }
  return missing;
}

/**
 * Validates a generated variation set enforces 4–10 variations, complete copy
 * fields, and distinct routes (no duplicate labels or identical hook+headline).
 */
export function validateVariationSet<
  T extends Pick<Variation, "label" | "hook" | "headline" | "primaryText" | "cta">,
>(items: T[], expectedCount?: number): { ok: true } | { ok: false; error: string } {
  if (items.length < VARIATION_COUNT_MIN || items.length > VARIATION_COUNT_MAX) {
    return {
      ok: false,
      error: `Campaign variations must contain between ${VARIATION_COUNT_MIN} and ${VARIATION_COUNT_MAX} items (got ${items.length}).`,
    };
  }
  if (expectedCount !== undefined && items.length !== expectedCount) {
    return {
      ok: false,
      error: `Expected ${expectedCount} variations, but received ${items.length}.`,
    };
  }

  const seenLabels = new Set<string>();
  const seenHooks = new Set<string>();

  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];
    if (!item) return { ok: false, error: `Variation ${i + 1} is missing.` };
    const missing = validateVariationFields(item);
    if (missing.length > 0) {
      return {
        ok: false,
        error: `Variation ${i + 1} is incomplete — missing ${missing.join(", ")}.`,
      };
    }
    const labelKey = normKey(item.label);
    if (seenLabels.has(labelKey)) {
      return {
        ok: false,
        error: `Duplicate variation label "${item.label.trim()}". Each variation must have a unique label.`,
      };
    }
    seenLabels.add(labelKey);

    const copyKey = `${normKey(item.hook)}||${normKey(item.headline)}`;
    if (seenHooks.has(copyKey)) {
      return {
        ok: false,
        error: `Variation "${item.label.trim()}" duplicates another variation's hook and headline.`,
      };
    }
    seenHooks.add(copyKey);
  }

  return { ok: true };
}

/** Validates an edited variation against the campaign's existing variation list. */
export function validateVariationEdit(
  incoming: Variation,
  existing: Variation[],
): { ok: true } | { ok: false; error: string } {
  if (!existing.some((item) => item.id === incoming.id)) {
    return { ok: false, error: "Variation not found in this campaign." };
  }
  const missing = validateVariationFields(incoming);
  if (missing.length > 0) {
    return {
      ok: false,
      error: `Complete required fields before saving: ${missing.join(", ")}.`,
    };
  }
  const incomingLabel = normKey(incoming.label);
  const duplicateLabel = existing.find(
    (item) => item.id !== incoming.id && normKey(item.label) === incomingLabel,
  );
  if (duplicateLabel) {
    return {
      ok: false,
      error: `Another variation is already named "${duplicateLabel.label}". Use a distinct label.`,
    };
  }
  const incomingCopy = `${normKey(incoming.hook)}||${normKey(incoming.headline)}`;
  const duplicateCopy = existing.find(
    (item) =>
      item.id !== incoming.id &&
      `${normKey(item.hook)}||${normKey(item.headline)}` === incomingCopy,
  );
  if (duplicateCopy) {
    return {
      ok: false,
      error: `Hook and headline duplicate "${duplicateCopy.label}". Keep each variation distinct.`,
    };
  }
  return { ok: true };
}

export const aiVariationSetSchema = z.object({
  variations: z.array(aiVariationSchema).min(1),
  recommended: z.string().default(""),
  why: z.string().default(""),
});

/* ---------------- Hook Lab ---------------- */

export const hookSchema = z.object({
  id: z.string(),
  hook: z.string(),
  why: z.string().default(""),
  style: z.string().default(""),
});
export type HookItem = z.infer<typeof hookSchema>;

export const hooksSchema = z.object({
  channel: z.string().default(""),
  items: z.array(hookSchema).default([]),
  updatedAt: z.string().default(""),
});
export type HookSet = z.infer<typeof hooksSchema>;

export const emptyPlan = (): ProductionPlan => productionPlanSchema.parse({});
