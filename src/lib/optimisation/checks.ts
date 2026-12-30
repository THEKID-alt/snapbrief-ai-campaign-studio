import type {
  AdsContent,
  CampaignSection,
  EmailContent,
  LandingContent,
  SectionType,
  SocialContent,
  StrategyContent,
  VideoContent,
} from "../campaign-schema";

export type CheckSeverity = "error" | "warning" | "info";

export type CheckResult = {
  id: string;
  severity: CheckSeverity;
  section: string;
  message: string;
};

const SECTION_LABELS: Record<string, string> = {
  strategy: "Strategy",
  ads: "Ads",
  social: "Social",
  email: "Email",
  video: "Video",
  landing: "Landing",
};

const PLATFORM_LIMITS: Record<string, number> = {
  twitter: 280,
  x: 280,
  instagram: 2200,
  linkedin: 3000,
  facebook: 63206,
  tiktok: 2200,
};

function sectionContent<T>(sections: CampaignSection[], type: SectionType): T | undefined {
  const s = sections.find((sec) => sec.section_type === type);
  if (!s) return undefined;
  return s.content as T;
}

/** Check for missing sections. */
function checkMissingSections(sections: CampaignSection[]): CheckResult[] {
  const results: CheckResult[] = [];
  const types: SectionType[] = ["strategy", "ads", "social", "email", "video", "landing"];
  for (const type of types) {
    const s = sections.find((sec) => sec.section_type === type);
    const hasContent = s && s.content && Object.keys(s.content as object).length > 0;
    if (!hasContent) {
      results.push({
        id: `missing-${type}`,
        severity: "error",
        section: SECTION_LABELS[type] ?? type,
        message: `${SECTION_LABELS[type] ?? type} section is missing.`,
      });
    }
  }
  return results;
}

/** Check for missing calls to action. */
function checkMissingCta(sections: CampaignSection[]): CheckResult[] {
  const results: CheckResult[] = [];

  const ads = sectionContent<AdsContent>(sections, "ads");
  if (ads?.variations) {
    ads.variations.forEach((v, i) => {
      if (!v.cta?.trim()) {
        results.push({
          id: `cta-ads-${i}`,
          severity: "warning",
          section: "Ads",
          message: `Ad variation ${i + 1} is missing a call to action.`,
        });
      }
    });
  }

  const email = sectionContent<EmailContent>(sections, "email");
  if (email && !email.cta?.trim()) {
    results.push({
      id: "cta-email",
      severity: "warning",
      section: "Email",
      message: "Email is missing a call to action.",
    });
  }

  const video = sectionContent<VideoContent>(sections, "video");
  if (video && !video.finalCta?.trim()) {
    results.push({
      id: "cta-video",
      severity: "warning",
      section: "Video",
      message: "Video is missing a final call to action.",
    });
  }

  const landing = sectionContent<LandingContent>(sections, "landing");
  if (landing) {
    if (!landing.heroCta?.trim()) {
      results.push({
        id: "cta-landing-hero",
        severity: "warning",
        section: "Landing",
        message: "Landing page is missing a hero call to action.",
      });
    }
    if (!landing.finalCta?.trim()) {
      results.push({
        id: "cta-landing-final",
        severity: "warning",
        section: "Landing",
        message: "Landing page is missing a final call to action.",
      });
    }
  }

  return results;
}

/** Check for text too long for the platform. */
function checkTextLength(sections: CampaignSection[]): CheckResult[] {
  const results: CheckResult[] = [];

  const social = sectionContent<SocialContent>(sections, "social");
  if (social?.posts) {
    social.posts.forEach((p, i) => {
      const limit = PLATFORM_LIMITS[p.platform.toLowerCase()];
      if (limit && p.content.length > limit) {
        results.push({
          id: `length-social-${i}`,
          severity: "warning",
          section: "Social",
          message: `Social post ${i + 1} (${p.platform}) exceeds ${limit} characters (${p.content.length}).`,
        });
      }
    });
  }

  const ads = sectionContent<AdsContent>(sections, "ads");
  if (ads?.variations) {
    ads.variations.forEach((v, i) => {
      if (v.primaryText && v.primaryText.length > 125) {
        results.push({
          id: `length-ads-${i}`,
          severity: "info",
          section: "Ads",
          message: `Ad variation ${i + 1} primary text is long (${v.primaryText.length} chars).`,
        });
      }
    });
  }

  return results;
}

/** Check for repeated copy across sections. */
function checkRepeatedCopy(sections: CampaignSection[]): CheckResult[] {
  const results: CheckResult[] = [];

  const ads = sectionContent<AdsContent>(sections, "ads");
  const social = sectionContent<SocialContent>(sections, "social");
  const email = sectionContent<EmailContent>(sections, "email");

  // Duplicate ad headlines
  if (ads?.variations && ads.variations.length > 1) {
    const headlines = ads.variations.map((v) => v.headline.trim().toLowerCase()).filter(Boolean);
    const seen = new Set<string>();
    for (const h of headlines) {
      if (seen.has(h)) {
        results.push({
          id: `repeat-ad-headline-${h}`,
          severity: "warning",
          section: "Ads",
          message: `Duplicate ad headline: "${h}".`,
        });
      }
      seen.add(h);
    }
  }

  // Duplicate social post content
  if (social?.posts && social.posts.length > 1) {
    const contents = social.posts.map((p) => p.content.trim().toLowerCase()).filter(Boolean);
    const seen = new Set<string>();
    for (const c of contents) {
      if (seen.has(c)) {
        results.push({
          id: `repeat-social-${c.slice(0, 20)}`,
          severity: "warning",
          section: "Social",
          message: `Duplicate social post content detected.`,
        });
      }
      seen.add(c);
    }
  }

  // Email subject matching an ad headline
  if (email?.subject && ads?.variations) {
    const subject = email.subject.trim().toLowerCase();
    for (const v of ads.variations) {
      if (v.headline.trim().toLowerCase() === subject) {
        results.push({
          id: "repeat-email-subject",
          severity: "info",
          section: "Email",
          message: "Email subject matches an ad headline.",
        });
        break;
      }
    }
  }

  return results;
}

export function runCampaignChecks(sections: CampaignSection[]): CheckResult[] {
  return [
    ...checkMissingSections(sections),
    ...checkMissingCta(sections),
    ...checkTextLength(sections),
    ...checkRepeatedCopy(sections),
  ];
}
