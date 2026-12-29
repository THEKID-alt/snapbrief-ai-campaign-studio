import { test } from "node:test";
import assert from "node:assert/strict";
import { validateResearchUrls } from "./research";

test("validateResearchUrls accepts up to any number of http/https URLs and skips blanks", () => {
  const { valid, fieldErrors } = validateResearchUrls([
    "https://example.com/a",
    "  ",
    "http://example.com/b",
    "",
    "https://example.com/c",
  ]);
  assert.deepEqual(valid, [
    "https://example.com/a",
    "http://example.com/b",
    "https://example.com/c",
  ]);
  assert.deepEqual(fieldErrors, {});
});

test("validateResearchUrls rejects non-http/https protocols per field", () => {
  const { valid, fieldErrors } = validateResearchUrls([
    "ftp://example.com/x",
    "file:///etc/passwd",
    "mailto:test@example.com",
    "https://example.com/ok",
  ]);
  assert.deepEqual(valid, ["https://example.com/ok"]);
  assert.deepEqual(fieldErrors, {
    0: "Only http/https URLs are allowed.",
    1: "Only http/https URLs are allowed.",
    2: "Only http/https URLs are allowed.",
  });
});

test("validateResearchUrls rejects malformed URLs per field", () => {
  const { valid, fieldErrors } = validateResearchUrls(["not a url", "https://example.com/ok"]);
  assert.deepEqual(valid, ["https://example.com/ok"]);
  assert.equal(fieldErrors[0], "Enter a valid URL.");
  assert.equal(fieldErrors[1], undefined);
});

test("validateResearchUrls trims and dedups nothing, returning valid URLs in order", () => {
  const { valid } = validateResearchUrls(["  https://example.com/a  ", "http://example.com/b"]);
  assert.deepEqual(valid, ["https://example.com/a", "http://example.com/b"]);
});
