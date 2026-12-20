import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyBrief, type CampaignBrief } from "./campaign-schema";
import { getReviewValidationIssues } from "./campaign-review";

function makeValidBrief(): CampaignBrief {
  return {
    ...emptyBrief(),
    name: "Aurora Sleep Tea Launch",
    product: {
      ...emptyBrief().product,
      name: "Aurora Sleep Tea",
      description: "Organic chamomile and tart cherry herbal tea formulated for restful sleep.",
      benefits: "Calms the mind before bed without morning grogginess",
      targetAudience: "Busy professionals aged 25-45",
    },
    objective: { primary: "Product launch", custom: "" },
    style: { preset: "Minimal", custom: "" },
  };
}

test("valid brief returns no review validation issues", () => {
  assert.deepEqual(getReviewValidationIssues(makeValidBrief()), []);
});

test("reports missing required fields with expected label and step", () => {
  const cases: Array<{
    name: string;
    mutate: (brief: CampaignBrief) => void;
    expectedPath: string;
    expectedLabel: string;
    expectedStepIndex: number;
    expectedStepLabel: string;
  }> = [
    {
      name: "missing product name",
      mutate: (b) => {
        b.product.name = "";
      },
      expectedPath: "product.name",
      expectedLabel: "Product or service name",
      expectedStepIndex: 0,
      expectedStepLabel: "Product",
    },
    {
      name: "missing description",
      mutate: (b) => {
        b.product.description = "";
      },
      expectedPath: "product.description",
      expectedLabel: "What is it?",
      expectedStepIndex: 0,
      expectedStepLabel: "Product",
    },
    {
      name: "missing benefits",
      mutate: (b) => {
        b.product.benefits = "";
      },
      expectedPath: "product.benefits",
      expectedLabel: "Main benefits",
      expectedStepIndex: 0,
      expectedStepLabel: "Product",
    },
    {
      name: "missing target audience",
      mutate: (b) => {
        b.product.targetAudience = "";
      },
      expectedPath: "product.targetAudience",
      expectedLabel: "Who is it for?",
      expectedStepIndex: 0,
      expectedStepLabel: "Product",
    },
    {
      name: "missing objective",
      mutate: (b) => {
        b.objective.primary = "";
      },
      expectedPath: "objective.primary",
      expectedLabel: "Campaign objective",
      expectedStepIndex: 1,
      expectedStepLabel: "Objective",
    },
    {
      name: "missing style",
      mutate: (b) => {
        b.style.preset = "";
      },
      expectedPath: "style.preset",
      expectedLabel: "Visual and copy style",
      expectedStepIndex: 3,
      expectedStepLabel: "Style",
    },
  ];

  for (const tc of cases) {
    const brief = makeValidBrief();
    tc.mutate(brief);
    const issues = getReviewValidationIssues(brief);
    const match = issues.find((i) => i.path === tc.expectedPath);
    assert.ok(match, `${tc.name}: expected issue for ${tc.expectedPath}`);
    assert.equal(match.label, tc.expectedLabel, tc.name);
    assert.equal(match.stepIndex, tc.expectedStepIndex, tc.name);
    assert.equal(match.stepLabel, tc.expectedStepLabel, tc.name);
  }
});

test("reports goal text over 500 characters under Anything else about the goal on Objective step", () => {
  const brief = makeValidBrief();
  brief.objective.custom = "x".repeat(501);
  const issues = getReviewValidationIssues(brief);
  assert.equal(issues.length, 1);
  assert.equal(issues[0]?.path, "objective.custom");
  assert.equal(issues[0]?.label, "Anything else about the goal?");
  assert.equal(issues[0]?.stepIndex, 1);
  assert.equal(issues[0]?.stepLabel, "Objective");
});

test("lists several problems at once with no duplicate paths", () => {
  const brief = emptyBrief();
  brief.objective.custom = "x".repeat(505);
  const issues = getReviewValidationIssues(brief);

  const paths = issues.map((i) => i.path);
  assert.equal(new Set(paths).size, paths.length);
  for (const expectedPath of [
    "name",
    "product.name",
    "product.description",
    "product.benefits",
    "product.targetAudience",
    "objective.primary",
    "objective.custom",
    "style.preset",
  ]) {
    assert.ok(paths.includes(expectedPath), `expected ${expectedPath} in issues`);
  }
});
