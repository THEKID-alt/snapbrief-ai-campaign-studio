import { test } from "node:test";
import assert from "node:assert/strict";
import { comparisonSchema, comparisonsSchema } from "./platform-schema";
import {
  comparisonInputSchema,
  buildComparisonSave,
  resolveComparisonVariations,
} from "./comparison";
import { variationSchema, variationCountSchema } from "./production-schema";

const base = { id: "6ba9f292-2e20-4cff-b01f-60d4e8e000c3", leftId: "a", rightId: "b" };
const old = {
  id: "old",
  leftId: "a",
  rightId: "b",
  leftLabel: "A",
  rightLabel: "B",
  winner: "right",
  createdAt: "original",
};

test("historical A/B records default C to empty without changing their preference", () => {
  const record = comparisonSchema.parse(old);
  assert.equal(record.thirdId, "");
  assert.equal(record.thirdLabel, "");
  assert.equal(record.winner, "right");
});

for (const winner of ["left", "right", "third", "undecided"] as const) {
  test(`A/B/C save round-trip preserves ${winner} preference`, () => {
    const input = comparisonInputSchema.parse({
      ...base,
      thirdId: "c",
      thirdLabel: "C",
      winner,
      notes: "Owner preference",
    });
    const result = buildComparisonSave({ items: [old] }, input, "new", "now");
    const [saved, historical] = comparisonsSchema.parse(JSON.parse(JSON.stringify(result))).items;
    assert.equal(saved?.thirdId, "c");
    assert.equal(saved?.thirdLabel, "C");
    assert.equal(saved?.winner, winner);
    assert.equal(saved?.notes, "Owner preference");
    assert.deepEqual(historical, comparisonSchema.parse(old));
  });
}

test("A/B save accepts omitted C and cannot retain a stale C label", () => {
  const result = buildComparisonSave(
    null,
    comparisonInputSchema.parse({ ...base, thirdLabel: "stale" }),
    "new",
    "now",
  );
  assert.equal(result.items[0]?.thirdId, "");
  assert.equal(result.items[0]?.thirdLabel, "");
});

test("empty and whitespace-only required selections are rejected", () => {
  for (const side of ["leftId", "rightId"]) {
    for (const value of ["", "   "])
      assert.equal(comparisonInputSchema.safeParse({ ...base, [side]: value }).success, false);
  }
});

test("duplicate selections are rejected for every A/B/C pair", () => {
  for (const input of [
    { ...base, rightId: "a" },
    { ...base, thirdId: "a" },
    { ...base, thirdId: "b" },
    { ...base, thirdId: " a " },
  ]) {
    assert.equal(comparisonInputSchema.safeParse(input).success, false);
  }
});

test("C cannot be preferred without a third variation", () => {
  assert.equal(comparisonInputSchema.safeParse({ ...base, winner: "third" }).success, false);
});

test("updating a comparison preserves its identity and creation timestamp", () => {
  const value = buildComparisonSave(
    { items: [old] },
    comparisonInputSchema.parse({ ...base, comparisonId: "old", thirdId: "c", winner: "third" }),
    "unused",
    "later",
  );
  assert.equal(value.items.length, 1);
  assert.equal(value.items[0]?.id, "old");
  assert.equal(value.items[0]?.createdAt, "original");
  assert.equal(value.items[0]?.updatedAt, "later");
  assert.equal(value.items[0]?.winner, "third");
});

test("missing update targets and corrupt history abort rather than replacing history", () => {
  assert.throws(
    () =>
      buildComparisonSave(
        { items: [old] },
        comparisonInputSchema.parse({ ...base, comparisonId: "missing" }),
        "new",
        "now",
      ),
    /Comparison not found/,
  );
  assert.throws(() =>
    buildComparisonSave(
      { items: [old, { winner: "invalid" }] },
      comparisonInputSchema.parse(base),
      "new",
      "now",
    ),
  );
});

test("selected variations must belong to the loaded campaign and use saved labels", () => {
  const variations = [
    variationSchema.parse({ id: "a", label: "Saved A" }),
    variationSchema.parse({ id: "b", label: "Saved B" }),
    variationSchema.parse({ id: "c", label: "Saved C" }),
  ];
  const resolved = resolveComparisonVariations(
    comparisonInputSchema.parse({ ...base, thirdId: "c", leftLabel: "spoofed" }),
    variations,
  );
  assert.equal(resolved.leftLabel, "Saved A");
  assert.equal(resolved.rightLabel, "Saved B");
  assert.equal(resolved.thirdLabel, "Saved C");
  assert.throws(
    () =>
      resolveComparisonVariations(
        comparisonInputSchema.parse({ ...base, thirdId: "foreign" }),
        variations,
      ),
    /no longer available/,
  );
});

test("comparison records never persist invented performance metrics", () => {
  const result = buildComparisonSave(
    null,
    comparisonInputSchema.parse({ ...base, ctr: 25, conversions: 100 }),
    "new",
    "now",
  );
  assert.equal("ctr" in (result.items[0] ?? {}), false);
  assert.equal("conversions" in (result.items[0] ?? {}), false);
});

test("variation count enforces four through ten inclusive", () => {
  for (let count = 4; count <= 10; count++) assert.equal(variationCountSchema.parse(count), count);
  for (const count of [0, 3, 11, 4.5])
    assert.equal(variationCountSchema.safeParse(count).success, false);
});
