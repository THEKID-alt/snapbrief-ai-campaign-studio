import { test } from "node:test";
import assert from "node:assert/strict";
import { getNextStepsPure } from "./next-steps";

const baseInput = {
  intelligence: {},
  persona: {},
  brief: {},
  brief_approved_at: "2026-01-01",
  selected_angle: "angle",
  review: {},
  sections: [
    { section_type: "strategy", is_demo: false },
    { section_type: "ads", is_demo: false },
    { section_type: "social", is_demo: false },
    { section_type: "email", is_demo: false },
    { section_type: "video", is_demo: false },
    { section_type: "landing", is_demo: false },
  ],
  assets: [{ kind: "image", status: "ready" }],
};

test("ungenerated campaign shows onboarding steps as high priority", () => {
  const result = getNextStepsPure({
    intelligence: null,
    persona: null,
    brief: null,
    brief_approved_at: null,
    selected_angle: null,
    review: null,
    sections: [],
    assets: [],
  });
  const highSteps = result.steps.filter((s) => s.priority === "high");
  assert.ok(highSteps.some((s) => s.id === "intelligence"));
  assert.ok(highSteps.some((s) => s.id === "persona"));
  assert.ok(highSteps.some((s) => s.id === "brief"));
  assert.ok(highSteps.some((s) => s.id === "generate"));
});

test("generated campaign puts review and images before onboarding", () => {
  const result = getNextStepsPure({
    ...baseInput,
    review: null,
    assets: [{ kind: "image", status: "pending" }],
    intelligence: null,
    persona: null,
  });
  const reviewIdx = result.steps.findIndex((s) => s.id === "review");
  const imagesIdx = result.steps.findIndex((s) => s.id === "images");
  const firstOnboardingIdx = result.steps.findIndex((s) => s.action === "onboarding");
  assert.ok(reviewIdx !== -1);
  assert.ok(imagesIdx !== -1);
  assert.ok(firstOnboardingIdx !== -1);
  assert.ok(reviewIdx < firstOnboardingIdx);
  assert.ok(imagesIdx < firstOnboardingIdx);
  const onboardingSteps = result.steps.filter((s) => s.action === "onboarding");
  assert.ok(onboardingSteps.every((s) => s.priority === "low"));
});

test("generated campaign onboarding wording does not say must happen before writing", () => {
  const result = getNextStepsPure({
    ...baseInput,
    intelligence: null,
    persona: null,
    brief: null,
    brief_approved_at: null,
    selected_angle: null,
  });
  const onboardingSteps = result.steps.filter((s) => s.action === "onboarding");
  for (const step of onboardingSteps) {
    assert.ok(!step.detail.toLowerCase().includes("before production"));
    assert.ok(!step.detail.toLowerCase().includes("before writing"));
    assert.ok(step.detail.toLowerCase().includes("optional"));
  }
});

test("generated campaign with missing sections shows section generation step", () => {
  const result = getNextStepsPure({
    ...baseInput,
    sections: [{ section_type: "strategy", is_demo: false }],
  });
  assert.ok(result.steps.some((s) => s.id.startsWith("sections-")));
  assert.ok(result.missingSections.length > 0);
});

test("generated campaign with demo content shows replace demo step", () => {
  const result = getNextStepsPure({
    ...baseInput,
    sections: baseInput.sections.map((s) => ({ ...s, is_demo: true })),
  });
  assert.ok(result.steps.some((s) => s.id === "demo"));
});

test("empty campaign returns polish step", () => {
  const result = getNextStepsPure({
    intelligence: {},
    persona: {},
    brief: {},
    brief_approved_at: "2026-01-01",
    selected_angle: "angle",
    review: {},
    sections: [
      { section_type: "strategy", is_demo: false },
      { section_type: "ads", is_demo: false },
      { section_type: "social", is_demo: false },
      { section_type: "email", is_demo: false },
      { section_type: "video", is_demo: false },
      { section_type: "landing", is_demo: false },
    ],
    assets: [{ kind: "image", status: "ready" }],
  });
  // review exists, so no review step; all sections present; no demo; images ready
  // should fall through to polish
  assert.ok(result.steps.some((s) => s.id === "polish"));
});
