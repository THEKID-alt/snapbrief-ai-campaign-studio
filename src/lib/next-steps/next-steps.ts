export type NextStep = {
  id: string;
  title: string;
  detail: string;
  priority: "high" | "medium" | "low";
  action: "onboarding" | "generate" | "section" | "studio" | "review" | "ask";
  target: string;
};

export type NextStepsInput = {
  intelligence: unknown;
  persona: unknown;
  brief: unknown;
  brief_approved_at: string | null;
  selected_angle: unknown;
  review: unknown;
  sections: Array<{ section_type: string; is_demo: boolean }>;
  assets: Array<{ kind: string; status: string }>;
};

export type NextStepsResult = {
  steps: NextStep[];
  missingSections: string[];
};

const SECTION_TYPES = ["strategy", "ads", "social", "email", "video", "landing"] as const;
const SECTION_LABELS: Record<string, string> = {
  strategy: "Strategy",
  ads: "Ads",
  social: "Social",
  email: "Email",
  video: "Video",
  landing: "Landing",
};

/**
 * Pure derivation of "what should I do next?" from campaign state.
 * For campaigns that already have generated content, onboarding steps become
 * optional improvements and review/editing/images/export come first.
 */
export function getNextStepsPure(input: NextStepsInput): NextStepsResult {
  const steps: NextStep[] = [];
  const done = new Set(input.sections.map((s) => s.section_type));
  const hasContent = done.size > 0;

  // Onboarding steps
  const onboardingSteps: NextStep[] = [];

  if (!input.intelligence) {
    onboardingSteps.push({
      id: "intelligence",
      title: "Let SnapBrief understand your product",
      detail: hasContent
        ? "Optional: run product intelligence to sharpen future generations. Can be added anytime."
        : "Run product intelligence so every later step works from real product truth.",
      priority: hasContent ? "low" : "high",
      action: "onboarding",
      target: "intelligence",
    });
  }
  if (!input.persona) {
    onboardingSteps.push({
      id: "persona",
      title: "Generate your customer persona",
      detail: hasContent
        ? "Optional: the persona sharpens headlines and hooks. Can be added anytime."
        : "The persona sharpens every headline, hook and email you generate.",
      priority: hasContent ? "low" : "high",
      action: "onboarding",
      target: "persona",
    });
  }
  if (!input.brief) {
    onboardingSteps.push({
      id: "brief",
      title: "Create and approve the campaign brief",
      detail: hasContent
        ? "Optional: the brief locks concept and positioning. Can be added anytime."
        : "The brief locks the concept, positioning, core message and CTA before production.",
      priority: hasContent ? "low" : "high",
      action: "onboarding",
      target: "brief",
    });
  } else if (!input.brief_approved_at) {
    onboardingSteps.push({
      id: "approve",
      title: "Approve your campaign brief",
      detail: hasContent
        ? "Optional: approving the brief starts the campaign workflow."
        : "Approving the brief starts the campaign workflow.",
      priority: hasContent ? "low" : "high",
      action: "onboarding",
      target: "brief",
    });
  }
  if (!input.selected_angle) {
    onboardingSteps.push({
      id: "angle",
      title: "Pick your strongest marketing angle",
      detail: hasContent
        ? "Optional: compare strategic directions to improve conversion odds."
        : "Compare strategic directions and lock the one with the best conversion odds.",
      priority: hasContent ? "low" : "medium",
      action: "onboarding",
      target: "angles",
    });
  }

  // Content generation steps
  const missing = SECTION_TYPES.filter((t) => !done.has(t));
  const contentSteps: NextStep[] = [];

  if (missing.length === SECTION_TYPES.length) {
    contentSteps.push({
      id: "generate",
      title: "Generate your campaign content",
      detail: "Strategy, ads, social, email, video script and landing copy in one pass.",
      priority: "high",
      action: "generate",
      target: "all",
    });
  } else if (missing.length) {
    contentSteps.push({
      id: `sections-${missing[0]}`,
      title: `Generate the ${SECTION_LABELS[missing[0]!]} section`,
      detail: `Still missing: ${missing.map((m) => SECTION_LABELS[m]).join(", ")}.`,
      priority: "medium",
      action: "section",
      target: missing[0]!,
    });
  }

  const imageAssets = input.assets.filter((a) => a.kind === "image");
  if (done.size > 0 && imageAssets.filter((a) => a.status === "ready").length === 0) {
    contentSteps.push({
      id: "images",
      title: "Create your campaign images",
      detail: "Generate real hero, lifestyle and social imagery in Creative Studio.",
      priority: "medium",
      action: "studio",
      target: "images",
    });
  }
  const pending = input.assets.filter((a) => a.status === "pending");
  if (pending.length) {
    contentSteps.push({
      id: "pending-assets",
      title: `${pending.length} planned asset${pending.length > 1 ? "s" : ""} waiting`,
      detail: "Open Creative Studio to generate the assets SnapBrief planned for you.",
      priority: "medium",
      action: "studio",
      target: "pending",
    });
  }
  if (done.size > 0 && !input.review) {
    contentSteps.push({
      id: "review",
      title: "Run a campaign review",
      detail: "Get an honest score plus the specific weaknesses worth fixing.",
      priority: "medium",
      action: "review",
      target: "review",
    });
  }
  if (input.sections.some((s) => s.is_demo)) {
    contentSteps.push({
      id: "demo",
      title: "Replace demo content",
      detail: "Some sections are clearly labelled demo data. Regenerate them with the AI provider.",
      priority: "high",
      action: "generate",
      target: "all",
    });
  }

  // Order: content steps first (review, editing, images, export), then onboarding as optional
  if (hasContent) {
    steps.push(...contentSteps);
    steps.push(...onboardingSteps);
  } else {
    // ungenerated: onboarding first, then content
    steps.push(...onboardingSteps);
    steps.push(...contentSteps);
  }

  if (!steps.length) {
    steps.push({
      id: "polish",
      title: "Polish with Ask SnapBrief",
      detail: 'Try "make it more premium" or "write stronger hooks" to refine the whole campaign.',
      priority: "low",
      action: "ask",
      target: "ask",
    });
  }

  return { steps, missingSections: missing };
}
