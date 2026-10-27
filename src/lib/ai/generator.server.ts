import {
  SECTION_TYPES,
  sectionSchemas,
  type CampaignBrief,
  type SectionType,
} from "../campaign-schema";
import { demoSection } from "./demo.server";
import { sectionPrompt, SYSTEM_PROMPT } from "./prompts.server";
import { AiError, type AiProvider } from "./provider.server";
import { resolveTextProvider } from "./gemini.server";

export type GeneratedSection = {
  sectionType: SectionType;
  content: unknown;
  isDemo: boolean;
};

export type GenerationResult = {
  sections: GeneratedSection[];
  isDemo: boolean;
  /** User-facing note describing how the content was produced. */
  notice: string;
};

const DEMO_NOTICE =
  "No AI provider is configured, so this campaign was filled with clearly labelled DEMO DATA derived from your brief. It is not live AI output.";

async function generateOne(
  provider: AiProvider,
  section: SectionType,
  brief: CampaignBrief,
  strategyContext?: unknown,
  extraContext?: string,
): Promise<unknown> {
  const raw = await provider.completeJson({
    system: SYSTEM_PROMPT,
    prompt: sectionPrompt(section, brief, strategyContext, extraContext),
  });
  const parsed = sectionSchemas[section].safeParse(raw);
  if (!parsed.success) {
    throw new AiError(
      "malformed",
      `The AI returned an unexpected shape for the ${section} section.`,
    );
  }
  return parsed.data;
}

/** Generates every section for a campaign. Falls back to demo data with no key. */
export async function generateCampaign(
  brief: CampaignBrief,
  extraContext?: string,
): Promise<GenerationResult> {
  const provider = resolveTextProvider();

  if (!provider) {
    return {
      isDemo: true,
      notice: DEMO_NOTICE,
      sections: SECTION_TYPES.map((sectionType) => ({
        sectionType,
        content: demoSection(sectionType, brief),
        isDemo: true,
      })),
    };
  }

  // Strategy first so the remaining sections stay consistent with it.
  const strategy = await generateOne(provider, "strategy", brief, undefined, extraContext);
  const rest = SECTION_TYPES.filter((s) => s !== "strategy");
  const results = await Promise.all(
    rest.map(async (sectionType) => ({
      sectionType,
      content: await generateOne(provider, sectionType, brief, strategy, extraContext),
      isDemo: false,
    })),
  );

  return {
    isDemo: false,
    notice: `Generated with live AI (${provider.model}).`,
    sections: [
      { sectionType: "strategy" as SectionType, content: strategy, isDemo: false },
      ...results,
    ],
  };
}

/** Regenerates a single section using the saved campaign context. */
export async function regenerateSection(
  section: SectionType,
  brief: CampaignBrief,
  strategyContext?: unknown,
  extraContext?: string,
): Promise<GeneratedSection & { notice: string }> {
  const provider = resolveTextProvider();
  if (!provider) {
    return {
      sectionType: section,
      content: demoSection(section, brief),
      isDemo: true,
      notice: DEMO_NOTICE,
    };
  }
  const content = await generateOne(provider, section, brief, strategyContext, extraContext);
  return {
    sectionType: section,
    content,
    isDemo: false,
    notice: `Regenerated with live AI (${provider.model}).`,
  };
}

export function aiErrorMessage(error: unknown): string {
  if (error instanceof AiError) return error.message;
  if (error instanceof Error) return error.message;
  return "Something went wrong while generating this campaign.";
}
