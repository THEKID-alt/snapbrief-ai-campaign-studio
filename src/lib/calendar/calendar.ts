import { downloadTextFile } from "../export";
import type {
  AdsContent,
  EmailContent,
  SectionType,
  SocialContent,
  VideoContent,
} from "../campaign-schema";

export const CALENDAR_DAYS = 14;

export type CalendarEntry = {
  day: number;
  date: string;
  kind: "social" | "email" | "ads" | "video";
  title: string;
  body: string;
  platform: string | undefined;
};

export type SectionInput = {
  section_type: SectionType;
  content: unknown;
};

export function addDays(date: Date, days: number): Date {
  const result = new Date(date);
  result.setUTCDate(result.getUTCDate() + days);
  return result;
}

export function formatDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function socialItems(content: unknown): Array<{ title: string; body: string; platform: string | undefined }> {
  const c = content as SocialContent | undefined;
  if (!c || !c.posts) return [];
  return c.posts.map((p) => ({
    title: p.hook || p.platform || "Social post",
    body: p.content,
    platform: p.platform,
  }));
}

function emailItems(content: unknown): Array<{ title: string; body: string; platform: string | undefined }> {
  const c = content as EmailContent | undefined;
  if (!c) return [];
  return [{ title: c.subject || "Email", body: c.body, platform: undefined }];
}

function adsItems(content: unknown): Array<{ title: string; body: string; platform: string | undefined }> {
  const c = content as AdsContent | undefined;
  if (!c || !c.variations) return [];
  return c.variations.map((v) => ({
    title: v.headline || "Ad",
    body: v.primaryText || "",
    platform: undefined,
  }));
}

function videoItems(content: unknown): Array<{ title: string; body: string; platform: string | undefined }> {
  const c = content as VideoContent | undefined;
  if (!c) return [];
  return [{ title: c.hook || "Video", body: c.visualDescription || "", platform: undefined }];
}

function collectRawItems(
  sections: SectionInput[],
): Array<{ kind: CalendarEntry["kind"]; title: string; body: string; platform: string | undefined }> {
  const items: Array<{ kind: CalendarEntry["kind"]; title: string; body: string; platform: string | undefined }> =
    [];
  for (const section of sections) {
    switch (section.section_type) {
      case "social":
        for (const item of socialItems(section.content)) {
          items.push({ kind: "social", ...item });
        }
        break;
      case "email":
        for (const item of emailItems(section.content)) {
          items.push({ kind: "email", ...item });
        }
        break;
      case "ads":
        for (const item of adsItems(section.content)) {
          items.push({ kind: "ads", ...item });
        }
        break;
      case "video":
        for (const item of videoItems(section.content)) {
          items.push({ kind: "video", ...item });
        }
        break;
    }
  }
  return items;
}

/**
 * Spreads a campaign's social, email, ads and video content across a 14-day
 * window starting at `startDate`. Pure: no side effects, no network.
 */
export function buildCalendar(sections: SectionInput[], startDate: Date): CalendarEntry[] {
  const items = collectRawItems(sections);
  const entries: CalendarEntry[] = [];
  if (items.length === 0) return entries;
  items.forEach((item, index) => {
    let offset: number;
    if (items.length <= CALENDAR_DAYS) {
      offset = Math.floor((index * CALENDAR_DAYS) / items.length);
    } else {
      offset = index % CALENDAR_DAYS;
    }
    entries.push({
      day: offset + 1,
      date: formatDate(addDays(startDate, offset)),
      kind: item.kind,
      title: item.title,
      body: item.body,
      platform: item.platform,
    });
  });
  return entries;
}

function escapeMarkdown(value: string): string {
  return value.replace(/\|/g, "\\|");
}

export function calendarToMarkdown(entries: CalendarEntry[], campaignName: string): string {
  const lines: string[] = [`# Content Calendar — ${campaignName}`, ""];
  if (entries.length === 0) {
    lines.push("_No content scheduled._");
    return lines.join("\n");
  }

  const byDay = new Map<number, CalendarEntry[]>();
  for (const entry of entries) {
    const list = byDay.get(entry.day) ?? [];
    list.push(entry);
    byDay.set(entry.day, list);
  }

  for (let day = 1; day <= CALENDAR_DAYS; day += 1) {
    const dayEntries = byDay.get(day);
    if (!dayEntries || dayEntries.length === 0) continue;
    lines.push(`## Day ${day} — ${dayEntries[0]!.date}`);
    lines.push("");
    for (const entry of dayEntries) {
      lines.push(`### ${entry.kind}: ${escapeMarkdown(entry.title)}`);
      lines.push("");
      lines.push(escapeMarkdown(entry.body));
      if (entry.platform) {
        lines.push(`*Platform: ${entry.platform}*`);
      }
      lines.push("");
    }
  }

  return lines.join("\n");
}

const FORMULA_PREFIXES = ["=", "+", "-", "@", "\t", "\r"];

function escapeCsvCell(value: unknown): string {
  if (value === undefined || value === null) return "";
  const s = String(value);
  if (FORMULA_PREFIXES.some((prefix) => s.startsWith(prefix))) {
    return `"\t${s.replace(/"/g, '""')}"`;
  }
  if (s.includes(",") || s.includes('"') || s.includes("\n") || s.includes("\r")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function calendarToCsv(entries: CalendarEntry[]): string {
  const headers = ["Day", "Date", "Kind", "Title", "Body", "Platform"];
  const rows: string[][] = [];
  for (const entry of entries) {
    rows.push([
      String(entry.day),
      entry.date,
      entry.kind,
      entry.title,
      entry.body,
      entry.platform ?? "",
    ]);
  }
  return [headers, ...rows]
    .map((row) => row.map(escapeCsvCell).join(","))
    .join("\n");
}

/** Browser-only: writes the calendar as Markdown and CSV files. */
export function downloadCalendar(filename: string, markdown: string, csv: string): void {
  downloadTextFile(`${filename}.md`, markdown);
  downloadTextFile(`${filename}.csv`, csv, "text/csv");
}
