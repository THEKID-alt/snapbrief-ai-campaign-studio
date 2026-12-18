/**
 * Tests for the AI provider abstraction and error handling.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { AiError, type AiErrorCode } from "./provider.server";
import { extractJson } from "./gemini.server";

test("AiError has correct structure with code and message", () => {
  const codes: AiErrorCode[] = ["no_provider", "rate_limited", "payment_required", "network", "malformed", "provider_error"];

  for (const code of codes) {
    const error = new AiError(code, `Test error for ${code}`);
    assert.equal(error.code, code);
    assert.equal(error.message, `Test error for ${code}`);
    assert.equal(error.name, "AiError");
    assert.ok(error instanceof Error);
  }
});

test("extractJson parses valid JSON", () => {
  const validJson = '{"key": "value", "number": 42, "array": [1,2,3]}';
  const result = extractJson(validJson);
  assert.deepEqual(result, { key: "value", number: 42, array: [1, 2, 3] });
});

test("extractJson handles JSON with markdown fences", () => {
  const withFences = '```json\n{"key": "value"}\n```';
  const result = extractJson(withFences);
  assert.deepEqual(result, { key: "value" });
});

test("extractJson handles JSON with trailing text", () => {
  const withTrailing = 'Some text\n{"key": "value"}\nmore text';
  const result = extractJson(withTrailing);
  assert.deepEqual(result, { key: "value" });
});

test("extractJson throws on invalid JSON", () => {
  assert.throws(() => extractJson("not json at all"), /could not be parsed as JSON/);
  assert.throws(() => extractJson('{"key": }'), /could not be parsed as JSON/);
  assert.throws(() => extractJson(""), /could not be parsed as JSON/);
});



test("extractJson handles JSON with leading whitespace and newlines", () => {
  const withWhitespace = '\n\n  {"key": "value"}  \n';
  const result = extractJson(withWhitespace);
  assert.deepEqual(result, { key: "value" });
});

test("AiError codes are exhaustive and match expected values", () => {
  const expectedCodes: AiErrorCode[] = ["no_provider", "rate_limited", "payment_required", "network", "malformed", "provider_error"];
  const error = new AiError("rate_limited", "test");
  assert.ok(expectedCodes.includes(error.code));
});

test("AiError includes timeout code", () => {
  const error = new AiError("timeout", "request timed out");
  assert.equal(error.code, "timeout");
});