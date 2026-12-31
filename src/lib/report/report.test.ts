import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildReportSections,
  hasGeneratedSections,
  buildReportMarkdown,
  reportFilename,
  reportSectionTypes,
  generatedSectionCount,
  REPORT_SECTION_ORDER,
} from "./report";

function makeCampaign(name = "Acme Launch") {
  return {
    id: "00000000-0000-0000-0000-000000000000",
    name,
    status: "ready",
    product: {
      name: "Widget",
      brandName: "Acme",
      description: "A widget.",
      benefits: "fast",
      targetAudience: "devs",
    },
    objective: { primary: "Product launch", custom: "" },
    audience: { ageRange: "", location: "", interests: "", painPoints: "", desiredOutcome: "" },
    style: { preset: "Minimal", custom: "" },
    is_demo: false,
    generated_at: "2026-01-01T00:00:00Z",
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
  } as any;
}

test("REPORT_SECTION_ORDER covers all six channel types in order", () => {
  assert.deepEqual(REPORT_SECTION_ORDER, [
    "strategy",
    "ads",
    "social",
    "email",
    "video",
    "landing",
  ]);
});

test("buildReportSections marks missing sections and keeps order", () => {
  const sections = [
    { section_type: "ads", content: { variations: [] } },
    { section_type: "strategy", content: { concept: "X" } },
  ];
  const result = buildReportSections(sections);
  assert.equal(result.length, 6);
  assert.equal(result[0]!.type, "strategy");
  assert.equal(result[0]!.present, true);
  assert.equal(result[1]!.type, "ads");
  assert.equal(result[1]!.present, true);
  assert.equal(result[2]!.type, "social");
  assert.equal(result[2]!.present, false);
  assert.equal(result[2]!.content, null);
});

test("buildReportSections handles empty input", () => {
  const result = buildReportSections([]);
  assert.equal(result.length, 6);
  assert.ok(result.every((section) => !section.present));
});

test("hasGeneratedSections detects any present content", () => {
  assert.ok(!hasGeneratedSections([]));
  assert.ok(!hasGeneratedSections([{ section_type: "ads", content: null }]));
  assert.ok(hasGeneratedSections([{ section_type: "ads", content: { variations: [] } }]));
});

test("generatedSectionCount counts present sections", () => {
  assert.equal(generatedSectionCount([]), 0);
  assert.equal(
    generatedSectionCount([
      { section_type: "ads", content: { variations: [] } },
      { section_type: "social", content: null },
    ]),
    1,
  );
});

test("buildReportMarkdown includes the campaign name and missing-section placeholders", () => {
  const campaign = makeCampaign("Acme Launch");
  const markdown = buildReportMarkdown(campaign, []);
  assert.ok(markdown.includes("# Acme Launch"));
  assert.ok(markdown.includes("Not generated yet."));
});

test("reportFilename slugifies the campaign name", () => {
  const campaign = makeCampaign("Acme Launch!!!");
  assert.equal(reportFilename(campaign), "acme-launch-report.md");
});

test("reportSectionTypes returns the ordered list", () => {
  assert.deepEqual(reportSectionTypes(), REPORT_SECTION_ORDER);
});
