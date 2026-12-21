import { test } from "node:test";
import assert from "node:assert/strict";
import {
  validateVariationEdit,
  validateVariationSet,
  variationCountSchema,
  variationSchema,
} from "./production-schema";

const items = Array.from({ length: 4 }, (_, index) =>
  variationSchema.parse({
    id: `qa-${index}`,
    label: `Route ${index}`,
    hook: `Hook ${index}`,
    headline: `Headline ${index}`,
    primaryText: "Actual product benefit",
    cta: "Learn more",
  }),
);

test("generation accepts four and ten variations and rejects out-of-range and fractional requests", () => {
  assert.equal(variationCountSchema.safeParse(4).success, true);
  assert.equal(variationCountSchema.safeParse(10).success, true);
  for (const count of [3, 11, 4.5])
    assert.equal(variationCountSchema.safeParse(count).success, false);
  assert.deepEqual(validateVariationSet(items, 4), { ok: true });
  assert.equal(validateVariationSet(items.slice(0, 3)).ok, false);
  assert.equal(validateVariationSet(items, 5).ok, false);
});

test("manual saves and AI rework reject empty required fields and foreign variation identities", () => {
  const first = items[0];
  assert.ok(first);
  for (const key of ["label", "hook", "headline", "primaryText", "cta"] as const) {
    const checked = validateVariationEdit({ ...first, [key]: " " }, items);
    assert.equal(checked.ok, false);
    if (!checked.ok) assert.match(checked.error, /Complete required fields/);
  }
  assert.equal(validateVariationEdit({ ...first, id: "other-campaign" }, items).ok, false);
});

test("generation, manual saves and AI rework reject normalized duplicate labels and copy", () => {
  const first = items[0];
  const second = items[1];
  assert.ok(first);
  assert.ok(second);
  const duplicateLabel = { ...first, label: `  ${second.label.toUpperCase()}  ` };
  const duplicateCopy = {
    ...first,
    hook: ` ${second.hook.toUpperCase()} `,
    headline: second.headline,
  };
  assert.equal(validateVariationEdit(duplicateLabel, items).ok, false);
  assert.equal(validateVariationEdit(duplicateCopy, items).ok, false);
  assert.equal(validateVariationSet([duplicateLabel, ...items.slice(1)], 4).ok, false);
  assert.equal(validateVariationSet([duplicateCopy, ...items.slice(1)], 4).ok, false);
});
