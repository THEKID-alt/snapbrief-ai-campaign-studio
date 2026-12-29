import { test } from "node:test";
import assert from "node:assert/strict";
import type { CampaignSection, SectionType } from "../campaign-schema";
import {
  buildCalendar,
  calendarToCsv,
  calendarToMarkdown,
  CALENDAR_DAYS,
} from "./calendar";

const start = new Date("2026-01-05T00:00:00Z"); // Monday

const socialSection: CampaignSection = {
  id: "s1",
  campaign_id: "c1",
  section_type: "social",
  content: {
    posts: [
      { platform: "Instagram", hook: "Monday hook", content: "Monday body", hashtags: "#a", notes: "" },
      { platform: "TikTok", hook: "", content: "TikTok body", hashtags: "", notes: "" },
    ],
  },
  is_demo: false,
  updated_at: "2026-01-01T00:00:00Z",
};

const emailSection: CampaignSection = {
  id: "s2",
  campaign_id: "c1",
  section_type: "email",
  content: { subject: "Hello", previewText: "preview", body: "Email body", cta: "Shop" },
  is_demo: false,
  updated_at: "2026-01-01T00:00:00Z",
};

const adsSection: CampaignSection = {
  id: "s3",
  campaign_id: "c1",
  section_type: "ads",
  content: {
    variations: [
      { headline: "Ad 1", primaryText: "Buy now", description: "", cta: "Go" },
      { headline: "Ad 2", primaryText: "Try it", description: "", cta: "Start" },
    ],
  },
  is_demo: false,
  updated_at: "2026-01-01T00:00:00Z",
};

const videoSection: CampaignSection = {
  id: "s4",
  campaign_id: "c1",
  section_type: "video",
  content: {
    duration: "15s",
    hook: "Video hook",
    visualDescription: "Pretty visuals",
    scenes: [{ timecode: "0:00", visual: "v", camera: "c", onScreenText: "t", voiceover: "vo" }],
    musicDirection: "m",
    finalCta: "cta",
  },
  is_demo: false,
  updated_at: "2026-01-01T00:00:00Z",
};

test("buildCalendar spreads content across 14 days", () => {
  const sections = [socialSection, emailSection, adsSection, videoSection];
  const entries = buildCalendar(sections, start);
  assert.equal(entries.length, 6); // 2 social + 1 email + 2 ads + 1 video
  assert.equal(entries[0]!.day, 1);
  assert.equal(entries[0]!.date, "2026-01-05");
  assert.equal(entries[1]!.day, 3);
  assert.equal(entries[1]!.date, "2026-01-07");
  assert.equal(entries[entries.length - 1]!.day, 12);
  assert.ok(entries.every((e) => e.day >= 1 && e.day <= CALENDAR_DAYS));
});

test("buildCalendar wraps items beyond day 14 back to day 1", () => {
  const manySocial: CampaignSection = {
    ...socialSection,
    content: {
      posts: Array.from({ length: 20 }, (_, i) => ({
        platform: "X",
        hook: `H${i}`,
        content: `C${i}`,
        hashtags: "",
        notes: "",
      })),
    },
  };
  const entries = buildCalendar([manySocial], start);
  assert.equal(entries.length, 20);
  assert.equal(entries[0]!.day, 1);
  assert.equal(entries[14]!.day, 1);
  assert.equal(entries[14]!.date, "2026-01-05");
});

test("buildCalendar handles missing sections without crashing", () => {
  const entries = buildCalendar([], start);
  assert.equal(entries.length, 0);
  const onlyStrategy: CampaignSection = {
    id: "st",
    campaign_id: "c1",
    section_type: "strategy",
    content: { concept: "x", audienceSummary: "y", coreMessage: "z", usp: "u", positioning: "p", angle: "a" },
    is_demo: false,
    updated_at: "2026-01-01T00:00:00Z",
  };
  assert.equal(buildCalendar([onlyStrategy], start).length, 0);
});

test("calendarToMarkdown includes each day's content", () => {
  const sections = [socialSection, emailSection];
  const entries = buildCalendar(sections, start);
  const md = calendarToMarkdown(entries, "Spring Launch");
  assert.ok(md.includes("# Content Calendar — Spring Launch"));
  assert.ok(md.includes("## Day 1 — 2026-01-05"));
  assert.ok(md.includes("### social: Monday hook"));
  assert.ok(md.includes("Monday body"));
  assert.ok(md.includes("### email: Hello"));
  assert.ok(md.includes("Email body"));
});

test("calendarToMarkdown handles empty entries", () => {
  const md = calendarToMarkdown([], "Campaign");
  assert.ok(md.includes("# Content Calendar — Campaign"));
  assert.ok(md.includes("_No content scheduled._"));
});

test("calendarToCSV produces a header row and one row per entry", () => {
  const sections = [videoSection];
  const entries = buildCalendar(sections, start);
  const csv = calendarToCsv(entries);
  const lines = csv.split("\n");
  assert.equal(lines[0]!, "Day,Date,Kind,Title,Body,Platform");
  assert.equal(lines.length, entries.length + 1);
  assert.ok(lines[1]!.includes("2026-01-05"));
  assert.ok(lines[1]!.includes("Video hook"));
});

test("calendarToCSV protects against formula injection", () => {
  const evilSocial: CampaignSection = {
    ...socialSection,
    content: {
      posts: [{ platform: "X", hook: "=1+1", content: "+100", hashtags: "", notes: "" }],
    },
  };
  const entries = buildCalendar([evilSocial], start);
  const csv = calendarToCsv(entries);
  // Formula-leading cells should be quoted with a leading tab, never raw at cell start
  assert.ok(csv.includes('"\t=1+1"'));
  assert.ok(!csv.includes(',=1+1'));
  assert.ok(!csv.startsWith('=1+1'));
  assert.ok(csv.includes('"\t+100"'));
  assert.ok(!csv.includes(',+100'));
});

test("calendarToCSV treats carriage-return-leading cells as formula risks", () => {
  const crSocial: CampaignSection = {
    ...socialSection,
    content: {
      posts: [{ platform: "X", hook: "\r=evil", content: "body", hashtags: "", notes: "" }],
    },
  };
  const entries = buildCalendar([crSocial], start);
  const csv = calendarToCsv(entries);
  // The cell must be quoted with a leading tab so the CR-prefixed formula cannot execute
  assert.ok(csv.includes('"\t'));
  assert.ok(!csv.includes(",\r=evil"));
  assert.ok(!csv.startsWith("\r=evil"));
});
