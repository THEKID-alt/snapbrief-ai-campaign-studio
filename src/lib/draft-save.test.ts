import { test } from "node:test";
import assert from "node:assert/strict";
import { clearSubmittedDraft, reconcileSavedDraft } from "./draft-save";

test("save completion adopts normalized persisted values when the draft is unchanged", () => {
  const submitted = { body: " Offer ", hashtags: ["coffee"] };
  const saved = { body: "Offer", hashtags: ["#coffee"] };
  assert.deepEqual(reconcileSavedDraft({ ...submitted }, submitted, saved), saved);
});

test("save completion preserves edits made while the request is in flight", () => {
  const submitted = { hook: "First edit" };
  const current = { hook: "Second edit" };
  assert.deepEqual(reconcileSavedDraft(current, submitted, { hook: "First edit" }), current);
});

test("late save completion never resurrects a discarded draft", () => {
  assert.equal(reconcileSavedDraft(null, { hook: "Edit" }, { hook: "Saved" }), null);
});

test("keyed campaign saves clear only the submitted edits and preserve later typing", () => {
  const submitted = { body: "Submitted" };
  assert.equal(clearSubmittedDraft({ ...submitted }, submitted), undefined);
  assert.deepEqual(clearSubmittedDraft({ body: "Typed later" }, submitted), {
    body: "Typed later",
  });
  assert.equal(clearSubmittedDraft(undefined, submitted), undefined);
});
