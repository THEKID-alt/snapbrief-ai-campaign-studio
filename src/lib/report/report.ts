import {
  SECTION_LABELS,
  SECTION_TYPES,
  type CampaignRecord,
  type SectionType,
} from "@/lib/campaign-schema";
import { campaignToMarkdown, slugify } from "@/lib/export";

export const REPORT_SECTION_ORDER: SectionType[] = [
  "strategy",
  "ads",
  "social",
  "email",
  "video",
  "landing",
];

export type ReportSection = {
  type: SectionType;
  label: string;
  content: unknown;
  present: boolean;
};

export type ReportCampaign = {
  campaign: CampaignRecord;
  sections: Array<{ section_type: string; content: unknown; is_demo: boolean }>;
};

/** Builds the ordered list of report sections, marking missing ones. Pure. */
export function buildReportSections(
  sections: Array<{ section_type: string; content: unknown }>,
): ReportSection[] {
  const byType = new Map(sections.map((section) => [section.section_type, section.content]));
  return REPORT_SECTION_ORDER.map((type) => {
    const content = byType.get(type);
    return {
      type,
      label: SECTION_LABELS[type],
      content: content ?? null,
      present: content != null,
    };
  });
}

/** True when at least one section has been generated. */
export function hasGeneratedSections(
  sections: Array<{ section_type: string; content: unknown }>,
): boolean {
  return sections.some((section) => section.content != null);
}

/** Builds the printable markdown report for a campaign. Pure. */
export function buildReportMarkdown(
  campaign: CampaignRecord,
  sections: Array<{ section_type: string; content: unknown; is_demo: boolean }>,
): string {
  return campaignToMarkdown(campaign, sections as any);
}

/** Filename used when downloading the markdown report. */
export function reportFilename(campaign: CampaignRecord): string {
  return `${slugify(campaign.name)}-report.md`;
}

/** The set of section types the report covers, in order. */
export function reportSectionTypes(): readonly SectionType[] {
  return REPORT_SECTION_ORDER;
}

/** Count of generated sections for a campaign. */
export function generatedSectionCount(
  sections: Array<{ section_type: string; content: unknown }>,
): number {
  return sections.filter((section) => section.content != null).length;
}
