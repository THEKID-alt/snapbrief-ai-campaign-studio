import { z } from "zod";
import { comparisonSchema, comparisonsSchema } from "./platform-schema";
import type { Variation } from "./production-schema";

/** Writes are strict; historical reads retain the legacy A/B defaults. */
export const comparisonInputSchema = z
  .object({
    id: z.string().uuid(),
    comparisonId: z.string().trim().min(1).max(60).optional(),
    kind: z.enum(["variation", "asset", "adaptation"]).default("variation"),
    leftId: z.string().trim().min(1).max(120),
    rightId: z.string().trim().min(1).max(120),
    thirdId: z.string().trim().max(120).default(""),
    leftLabel: z.string().trim().max(200).default(""),
    rightLabel: z.string().trim().max(200).default(""),
    thirdLabel: z.string().trim().max(200).default(""),
    winner: z.enum(["left", "right", "third", "undecided"]).default("undecided"),
    notes: z.string().max(2000).default(""),
  })
  .superRefine((value, ctx) => {
    const ids = [value.leftId, value.rightId, ...(value.thirdId ? [value.thirdId] : [])];
    if (new Set(ids).size !== ids.length)
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Choose different variations for A, B and C.",
      });
    if (value.winner === "third" && !value.thirdId)
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Choose variation C before preferring it.",
      });
  });

export type ComparisonInput = z.infer<typeof comparisonInputSchema>;

/** Never trust client labels or associate another campaign's variations. */
export function resolveComparisonVariations(
  input: ComparisonInput,
  variations: Variation[],
): ComparisonInput {
  const selection = [input.leftId, input.rightId, ...(input.thirdId ? [input.thirdId] : [])];
  const matched = selection.map((id) => variations.find((item) => item.id === id));
  if (matched.some((item) => !item))
    throw new Error("A selected variation is no longer available in this campaign. Choose again.");
  return {
    ...input,
    leftLabel: matched[0]?.label ?? "",
    rightLabel: matched[1]?.label ?? "",
    thirdLabel: matched[2]?.label ?? "",
  };
}

/** Reject corrupt history rather than silently replacing it with an empty list. */
export function buildComparisonSave(
  stored: unknown,
  input: ComparisonInput,
  recordId: string,
  now: string,
) {
  const data = comparisonInputSchema.parse(input);
  const { items } = comparisonsSchema.parse(stored ?? { items: [] });
  const existing = data.comparisonId
    ? items.find((item) => item.id === data.comparisonId)
    : undefined;
  if (data.comparisonId && !existing) throw new Error("Comparison not found");
  const record = comparisonSchema.parse({
    ...data,
    id: existing?.id ?? recordId,
    thirdLabel: data.thirdId ? data.thirdLabel : "",
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  });
  return comparisonsSchema.parse({
    items: existing
      ? items.map((item) => (item.id === existing.id ? record : item))
      : [record, ...items].slice(0, 40),
  });
}
