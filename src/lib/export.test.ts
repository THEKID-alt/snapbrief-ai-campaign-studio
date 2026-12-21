import { test } from "node:test";
import assert from "node:assert/strict";
import type { CampaignRecord, SectionType } from "./campaign-schema";
import { campaignToMarkdown } from "./export";

const campaign: CampaignRecord = {
  id: "c_1",
  name: "Spring Launch",
  status: "draft",
  product: {
    name: "Aqua Bottle",
    brandName: "Aqua",
    description: "Insulated reusable bottle.",
    category: "",
    price: "",
    benefits: "",
    features: "",
    targetAudience: "",
    brandTone: "",
    sellingPoint: "",
    cta: "",
  },
  objective: { primary: "Product launch", custom: "" },
  audience: { ageRange: "", location: "", interests: "", painPoints: "", desiredOutcome: "" },
  style: { preset: "Premium", custom: "" },
  is_demo: false,
  generated_at: null,
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
};

const sections: Array<{ section_type: SectionType; content: unknown; is_demo: boolean }> = [
  {
    section_type: "strategy",
    content: {
      concept: "Refill everywhere.",
      audienceSummary: "Runners and commuters",
      coreMessage: "Hydrate more.",
      usp: "Keeps water cold 24h",
      positioning: "Premium eco",
      angle: "Sustainability",
    },
    is_demo: false,
  },
  {
    section_type: "ads",
    content: {
      variations: [
        {
          headline: "Stay hydrated",
          primaryText: "Drink more water",
          description: "",
          cta: "Buy now",
        },
      ],
    },
    is_demo: false,
  },
  {
    section_type: "social",
    content: {
      posts: [
        {
          platform: "Instagram",
          hook: "Hook it",
          content: "Post content",
          hashtags: "#water",
          notes: "",
        },
      ],
    },
    is_demo: false,
  },
  {
    section_type: "email",
    content: { subject: "Launch!", previewText: "preview", body: "Body text", cta: "Shop" },
    is_demo: false,
  },
  {
    section_type: "video",
    content: {
      duration: "15s",
      hook: "Video hook",
      visualDescription: "Visuals",
      scenes: [{ timecode: "0:00", visual: "v", camera: "c", onScreenText: "t", voiceover: "vo" }],
      musicDirection: "m",
      finalCta: "cta",
    },
    is_demo: false,
  },
  {
    section_type: "landing",
    content: {
      heroHeadline: "Hero",
      heroSubheading: "Sub",
      heroCta: "Go",
      problem: "Problem",
      benefits: ["b1"],
      features: [{ title: "t", description: "d" }],
      socialProofPlaceholder: "sp",
      faq: [{ question: "q", answer: "a" }],
      finalCta: "fc",
    },
    is_demo: false,
  },
];

test("campaignToMarkdown includes each section's content", () => {
  const md = campaignToMarkdown(campaign, sections);
  assert.ok(md.includes("# Spring Launch"));
  assert.ok(md.includes("## Strategy"));
  assert.ok(md.includes("Refill everywhere."));
  assert.ok(md.includes("## Ads"));
  assert.ok(md.includes("Stay hydrated"));
  assert.ok(md.includes("## Social"));
  assert.ok(md.includes("Hook it"));
  assert.ok(md.includes("## Email"));
  assert.ok(md.includes("Launch!"));
  assert.ok(md.includes("## Video ad concept"));
  assert.ok(md.includes("15s"));
  assert.ok(md.includes("## Landing page"));
  assert.ok(md.includes("Hero"));
  assert.ok(!md.includes("DEMO DATA"));
});

test("campaignToMarkdown handles missing sections without crashing", () => {
  const md = campaignToMarkdown(campaign, [sections[0]!, sections[3]!]);
  assert.ok(md.includes("# Spring Launch"));
  assert.ok(md.includes("Refill everywhere."));
  assert.ok(md.includes("Launch!"));
  assert.ok(!md.includes("Stay hydrated"));
  assert.ok(md.includes("## Ads"));
  assert.ok(md.includes("_Not generated yet._"));
});

test("campaignToMarkdown does not output empty headings", () => {
  const emptySections: Array<{ section_type: SectionType; content: unknown; is_demo: boolean }> = [
    {
      section_type: "strategy",
      content: {
        concept: "",
        audienceSummary: "",
        coreMessage: "",
        usp: "",
        positioning: "",
        angle: "",
      },
      is_demo: false,
    },
    {
      section_type: "ads",
      content: { variations: [{ headline: "", primaryText: "", description: "", cta: "" }] },
      is_demo: false,
    },
    {
      section_type: "social",
      content: { posts: [{ platform: "", hook: "", content: "", hashtags: "", notes: "" }] },
      is_demo: false,
    },
    {
      section_type: "email",
      content: { subject: "", previewText: "", body: "", cta: "" },
      is_demo: false,
    },
    {
      section_type: "video",
      content: {
        duration: "",
        hook: "",
        visualDescription: "",
        scenes: [{ timecode: "", visual: "", camera: "", onScreenText: "", voiceover: "" }],
        musicDirection: "",
        finalCta: "",
      },
      is_demo: false,
    },
    {
      section_type: "landing",
      content: {
        heroHeadline: "",
        heroSubheading: "",
        heroCta: "",
        problem: "",
        benefits: [""],
        features: [{ title: "", description: "" }],
        socialProofPlaceholder: "",
        faq: [{ question: "", answer: "" }],
        finalCta: "",
      },
      is_demo: false,
    },
  ];
  const md = campaignToMarkdown(campaign, emptySections);
  for (const line of md.split("\n")) {
    assert.ok(!/^#+\s*$/.test(line), `found empty heading: ${JSON.stringify(line)}`);
  }
});

test("campaignToMarkdown flags demo campaigns", () => {
  const demoSections = sections.map((s) => ({ ...s, is_demo: true }));
  const md = campaignToMarkdown(campaign, demoSections);
  assert.ok(
    md.includes(
      "> **DEMO DATA** — this campaign was produced without a live AI provider. Replace before publishing.",
    ),
  );
});
