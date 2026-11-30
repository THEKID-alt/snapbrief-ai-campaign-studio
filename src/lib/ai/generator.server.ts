import {
  adVariationSchema,
  SECTION_TYPES,
  sectionSchemas,
  socialPostSchema,
  type AdVariation,
  type CampaignBrief,
  type SectionType,
  type SocialPost,
} from "../campaign-schema";
import { demoSection } from "./demo.server";
import { sectionPrompt, singleAssetPrompt, SYSTEM_PROMPT } from "./prompts.server";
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

/** Generates only the requested missing sections without overwriting existing ones. */
export async function generateMissingSections(
  missingTypes: readonly SectionType[],
  brief: CampaignBrief,
  existingStrategy?: unknown,
  extraContext?: string,
): Promise<GenerationResult> {
  if (missingTypes.length === 0) {
    return {
      isDemo: false,
      notice: "All campaign channels are already generated.",
      sections: [],
    };
  }

  const provider = resolveTextProvider();
  if (!provider) {
    return {
      isDemo: true,
      notice: DEMO_NOTICE,
      sections: missingTypes.map((sectionType) => ({
        sectionType,
        content: demoSection(sectionType, brief),
        isDemo: true,
      })),
    };
  }

  const generated: GeneratedSection[] = [];
  let strategyContext = existingStrategy;

  if (missingTypes.includes("strategy")) {
    const strategy = await generateOne(provider, "strategy", brief, undefined, extraContext);
    strategyContext = strategy;
    generated.push({ sectionType: "strategy", content: strategy, isDemo: false });
  }

  const remaining = missingTypes.filter((s) => s !== "strategy");
  if (remaining.length > 0) {
    const restResults = await Promise.all(
      remaining.map(async (sectionType) => ({
        sectionType,
        content: await generateOne(provider, sectionType, brief, strategyContext, extraContext),
        isDemo: false,
      })),
    );
    generated.push(...restResults);
  }

  return {
    isDemo: false,
    notice: `Generated ${generated.length} missing channel${generated.length === 1 ? "" : "s"} with live AI (${provider.model}).`,
    sections: generated,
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

/** Regenerates a single ad variation or social post while preserving sibling assets. */
export async function regenerateAsset(args: {
  sectionType: "ads" | "social";
  brief: CampaignBrief;
  currentAsset: AdVariation | SocialPost;
  siblingAssets: Array<AdVariation | SocialPost>;
  strategyContext?: unknown;
  extraContext?: string;
}): Promise<{ asset: AdVariation | SocialPost; isDemo: boolean; notice: string }> {
  const provider = resolveTextProvider();
  if (!provider) {
    const demo = demoSection(args.sectionType, args.brief);
    if (args.sectionType === "ads") {
      const variations = (demo as { variations: AdVariation[] }).variations;
      const replacement =
        variations[args.siblingAssets.length % variations.length] ?? variations[0]!;
      return { asset: replacement, isDemo: true, notice: DEMO_NOTICE };
    }
    const posts = (demo as { posts: SocialPost[] }).posts;
    const targetPlatform = (args.currentAsset as SocialPost).platform;
    const matched =
      posts.find((p) => p.platform.toLowerCase() === targetPlatform.toLowerCase()) ??
      posts[args.siblingAssets.length % posts.length] ??
      posts[0]!;
    return {
      asset: targetPlatform ? { ...matched, platform: targetPlatform } : matched,
      isDemo: true,
      notice: DEMO_NOTICE,
    };
  }

  const raw = await provider.completeJson({
    system: SYSTEM_PROMPT,
    prompt: singleAssetPrompt(args),
  });
  const schema = args.sectionType === "ads" ? adVariationSchema : socialPostSchema;
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    throw new AiError(
      "malformed",
      `The AI returned an unexpected shape for that ${args.sectionType === "ads" ? "ad variation" : "social post"}.`,
    );
  }
  return {
    asset: parsed.data,
    isDemo: false,
    notice: `Regenerated with live AI (${provider.model}).`,
  };
}

export function aiErrorMessage(error: unknown): string {
  if (error instanceof AiError) return error.message;
  if (error instanceof Error) return error.message;
  return "Something went wrong while generating this campaign.";
}
