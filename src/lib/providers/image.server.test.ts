/**
 * Tests for the image provider's error handling and configuration honesty.
 * Mocks globalThis.fetch — no real API calls, no credits spent.
 */

import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { AiError } from "../ai/provider.server";
import { generateImage, imageProviderConfigured } from "./image.server";

const originalFetch = globalThis.fetch;
const KEY_ENV = "LOVABLE_API_KEY";

/** In-memory placeholder only — never a real key. */
const DUMMY_KEY = "test-dummy-key-not-real";

let savedKey: string | undefined;

beforeEach(() => {
  savedKey = process.env[KEY_ENV];
  fetchCallCount = 0;
  globalThis.fetch = originalFetch;
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  if (savedKey === undefined) delete process.env[KEY_ENV];
  else process.env[KEY_ENV] = savedKey;
});

let fetchCallCount = 0;

function mockFetchResponse(status: number, body: string) {
  globalThis.fetch = async () => {
    fetchCallCount++;
    return new Response(body, { status });
  };
}

test("missing key: imageProviderConfigured is false and generateImage throws no_provider", async () => {
  delete process.env[KEY_ENV];

  assert.equal(imageProviderConfigured(), false);
  try {
    await generateImage({ prompt: "a product photo" });
    assert.fail("Should have thrown");
  } catch (error) {
    assert.ok(error instanceof AiError);
    assert.equal(error.code, "no_provider");
    assert.ok(error.message.includes("NOT CONFIGURED"));
    assert.ok(error.message.includes(KEY_ENV));
  }
  // No HTTP request was made at all.
  assert.equal(fetchCallCount, 0);
});

test("HTTP 429 gives the rate-limit error", async () => {
  process.env[KEY_ENV] = DUMMY_KEY;
  assert.equal(imageProviderConfigured(), true);
  mockFetchResponse(429, "busy");

  try {
    await generateImage({ prompt: "a product photo" });
    assert.fail("Should have thrown");
  } catch (error) {
    assert.ok(error instanceof AiError);
    assert.equal(error.code, "rate_limited");
    assert.ok(error.message.toLowerCase().includes("rate limit"));
  }
  assert.equal(fetchCallCount, 1);
});

test("HTTP 402 gives the exhausted-credits error", async () => {
  process.env[KEY_ENV] = DUMMY_KEY;
  mockFetchResponse(402, "payment required");

  try {
    await generateImage({ prompt: "a product photo" });
    assert.fail("Should have thrown");
  } catch (error) {
    assert.ok(error instanceof AiError);
    assert.equal(error.code, "payment_required");
    assert.ok(error.message.toLowerCase().includes("credits"));
  }
  assert.equal(fetchCallCount, 1);
});

test("other HTTP errors give provider_error with the status", async () => {
  process.env[KEY_ENV] = DUMMY_KEY;
  mockFetchResponse(500, "boom");

  try {
    await generateImage({ prompt: "a product photo" });
    assert.fail("Should have thrown");
  } catch (error) {
    assert.ok(error instanceof AiError);
    assert.equal(error.code, "provider_error");
    assert.ok(error.message.includes("500"));
  }
});

test("successful response returns base64 image data", async () => {
  process.env[KEY_ENV] = DUMMY_KEY;
  globalThis.fetch = async () => {
    fetchCallCount++;
    return new Response(JSON.stringify({ data: [{ b64_json: "aGVsbG8=" }] }), { status: 200 });
  };

  const image = await generateImage({ prompt: "a product photo", aspectRatio: "1:1" });
  assert.equal(image.base64, "aGVsbG8=");
  assert.equal(image.mimeType, "image/png");
  assert.equal(image.provider, "lovable-gateway");
  assert.ok(image.model.length > 0);
  assert.equal(fetchCallCount, 1);
});