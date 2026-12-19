import { campaignBriefSchema, type CampaignBrief } from "@/lib/campaign-schema";

export const STEPS = ["Product", "Objective", "Audience", "Style", "Review"] as const;

export type StepIndex = 0 | 1 | 2 | 3 | 4;

export type FieldMeta = {
  label: string;
  stepIndex: StepIndex;
  errorKey: string;
};

export const FIELD_META: Record<string, FieldMeta> = {
  name: { label: "Campaign name", stepIndex: 4, errorKey: "campaignName" },
  "product.name": { label: "Product or service name", stepIndex: 0, errorKey: "productName" },
  "product.brandName": { label: "Brand name", stepIndex: 0, errorKey: "brandName" },
  "product.description": { label: "What is it?", stepIndex: 0, errorKey: "description" },
  "product.category": { label: "Category", stepIndex: 0, errorKey: "category" },
  "product.price": { label: "Price", stepIndex: 0, errorKey: "price" },
  "product.benefits": { label: "Main benefits", stepIndex: 0, errorKey: "benefits" },
  "product.features": { label: "Key features", stepIndex: 0, errorKey: "features" },
  "product.targetAudience": { label: "Who is it for?", stepIndex: 0, errorKey: "targetAudience" },
  "product.brandTone": { label: "Brand tone", stepIndex: 3, errorKey: "brandTone" },
  "product.sellingPoint": { label: "Main selling point", stepIndex: 0, errorKey: "sellingPoint" },
  "product.cta": { label: "Preferred call to action", stepIndex: 3, errorKey: "cta" },
  "objective.primary": { label: "Campaign objective", stepIndex: 1, errorKey: "objective" },
  "objective.custom": {
    label: "Anything else about the goal?",
    stepIndex: 1,
    errorKey: "objectiveCustom",
  },
  "audience.ageRange": { label: "Age range", stepIndex: 2, errorKey: "ageRange" },
  "audience.location": { label: "Location", stepIndex: 2, errorKey: "location" },
  "audience.interests": { label: "Interests", stepIndex: 2, errorKey: "interests" },
  "audience.painPoints": { label: "Pain points", stepIndex: 2, errorKey: "painPoints" },
  "audience.desiredOutcome": { label: "Desired outcome", stepIndex: 2, errorKey: "desiredOutcome" },
  "style.preset": { label: "Visual and copy style", stepIndex: 3, errorKey: "style" },
  "style.custom": { label: "Style notes", stepIndex: 3, errorKey: "styleCustom" },
};

export type ReviewValidationIssue = {
  path: string;
  label: string;
  message: string;
  stepIndex: StepIndex;
  stepLabel: (typeof STEPS)[number];
  errorKey: string;
};

export function getReviewValidationIssues(targetBrief: CampaignBrief): ReviewValidationIssue[] {
  const name = targetBrief.name.trim() || targetBrief.product.name.trim();
  const parsed = campaignBriefSchema.safeParse({ ...targetBrief, name });
  if (parsed.success) return [];

  const seen = new Set<string>();
  const issues: ReviewValidationIssue[] = [];
  for (const issue of parsed.error.issues) {
    const path = issue.path.map(String).join(".");
    if (seen.has(path)) continue;
    seen.add(path);
    const meta: FieldMeta = FIELD_META[path] ?? {
      label: path || "Campaign details",
      stepIndex: 0,
      errorKey: path || "campaignDetails",
    };
    issues.push({
      path,
      label: meta.label,
      message: issue.message,
      stepIndex: meta.stepIndex,
      stepLabel: STEPS[meta.stepIndex],
      errorKey: meta.errorKey,
    });
  }
  return issues;
}
