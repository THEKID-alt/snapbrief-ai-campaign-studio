/**
 * Tests for the image provider's error handling and configuration honesty.
 * Mocks globalThis.fetch — no real API calls, no credits spent.
 * Env vars are manipulated in memory only and always restored — no real
 * secrets are read, printed or committed.
 */

import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { AiError } from "../ai/provider.server";
import {
  generateImage,
  imageProviderConfigured,
  resolveImageProvider,
} from "./image.server";

const originalFetch = globalThis.fetch;

/** In-memory placeholders only — never real keys. */
const DUMMY_KEY = "test-dummy-key-not-real";
const DUMMY_ACCOUNT = "test-account-id-not-real";
const DUMMY_TOKEN = "test-token-not-real";

const MANAGED_ENV = [
  "LOVABLE_API_KEY",
  "CLOUDFLARE_ACCOUNT_ID",
  "CLOUDFLARE_API_TOKEN",
  "SNAPBRIEF_IMAGE_MODEL",
  "SNAPBRIEF_CLOUDFLARE_IMAGE_MODEL",
] as const;

let saved: Record<string, string | undefined> = {};
let fetchCallCount = 0;
let lastRequest: { url: string; headers: Record<string, string>; body: string } | null = null;

beforeEach(() => {
  saved = {};
  for (const name of MANAGED_ENV) {
    saved[name] = process.env[name];
    delete process.env[name];
  }
  fetchCallCount = 0;
  lastRequest = null;
  globalThis.fetch = originalFetch;
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  for (const name of MANAGED_ENV) {
    if (saved[name] === undefined) delete process.env[name];
    else process.env[name] = saved[name];
  }
});

function mockFetchResponse(status: number, body: string) {
  globalThis.fetch = async (url: string | URL | Request, options?: RequestInit) => {
    fetchCallCount++;
    lastRequest = {
      url: typeof url === "string" ? url : url.toString(),
      headers: (options?.headers ?? {}) as Record<string, string>,
      body: typeof options?.body === "string" ? options.body : "",
    };
    return new Response(body, { status });
  };
}

function configureCloudflare() {
  process.env["CLOUDFLARE_ACCOUNT_ID"] = DUMMY_ACCOUNT;
  process.env["CLOUDFLARE_API_TOKEN"] = DUMMY_TOKEN;
}

// ---------------------------------------------------------------------------
// Lovable gateway (existing behaviour)
// ---------------------------------------------------------------------------

test("missing key: imageProviderConfigured is false and generateImage throws no_provider", async () => {
  assert.equal(imageProviderConfigured(), false);
  assert.equal(resolveImageProvider(), null);
  try {
    await generateImage({ prompt: "a product photo" });
    assert.fail("Should have thrown");
  } catch (error) {
    assert.ok(error instanceof AiError);
    assert.equal(error.code, "no_provider");
    assert.ok(error.message.includes("NOT CONFIGURED"));
    assert.ok(error.message.includes("LOVABLE_API_KEY"));
    assert.ok(error.message.includes("CLOUDFLARE_ACCOUNT_ID"));
  }
  // No HTTP request was made at all.
  assert.equal(fetchCallCount, 0);
});

test("gateway HTTP 429 gives the rate-limit error", async () => {
  process.env["LOVABLE_API_KEY"] = DUMMY_KEY;
  assert.equal(imageProviderConfigured(), true);
  assert.equal(resolveImageProvider(), "lovable-gateway");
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

test("gateway HTTP 402 gives the exhausted-credits error", async () => {
  process.env["LOVABLE_API_KEY"] = DUMMY_KEY;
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

test("gateway other HTTP errors give provider_error with the status", async () => {
  process.env["LOVABLE_API_KEY"] = DUMMY_KEY;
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

test("gateway successful response returns base64 image data", async () => {
  process.env["LOVABLE_API_KEY"] = DUMMY_KEY;
  mockFetchResponse(200, JSON.stringify({ data: [{ b64_json: "aGVsbG8=" }] }));

  const image = await generateImage({ prompt: "a product photo", aspectRatio: "1:1" });
  assert.equal(image.base64, "aGVsbG8=");
  assert.equal(image.mimeType, "image/png");
  assert.equal(image.provider, "lovable-gateway");
  assert.equal(image.notice, undefined);
  assert.ok(image.model.length > 0);
  assert.equal(fetchCallCount, 1);
});

test("partial Cloudflare config falls back to the gateway (existing behaviour)", async () => {
  // Only the account id, no token → gateway must still be used.
  process.env["CLOUDFLARE_ACCOUNT_ID"] = DUMMY_ACCOUNT;
  process.env["LOVABLE_API_KEY"] = DUMMY_KEY;
  assert.equal(resolveImageProvider(), "lovable-gateway");

  mockFetchResponse(200, JSON.stringify({ data: [{ b64_json: "aGVsbG8=" }] }));
  const image = await generateImage({ prompt: "a product photo" });
  assert.equal(image.provider, "lovable-gateway");
  assert.ok(lastRequest?.url.includes("ai.gateway.lovable.dev"));
});

// ---------------------------------------------------------------------------
// Cloudflare Workers AI FLUX.1 [schnell]
// ---------------------------------------------------------------------------

test("Cloudflare preferred when both vars set; success returns JPEG base64", async () => {
  configureCloudflare();
  process.env["LOVABLE_API_KEY"] = DUMMY_KEY; // gateway also present — Cloudflare must win
  assert.equal(resolveImageProvider(), "cloudflare-workers-ai");

  mockFetchResponse(
    200,
    JSON.stringify({ success: true, errors: [], messages: [], result: { image: "aGVsbG8=" } }),
  );

  const image = await generateImage({ prompt: "a product photo", aspectRatio: "1:1" });
  assert.equal(image.base64, "aGVsbG8=");
  assert.equal(image.mimeType, "image/jpeg");
  assert.equal(image.provider, "cloudflare-workers-ai");
  assert.equal(image.model, "@cf/black-forest-labs/flux-1-schnell");
  assert.equal(image.notice, undefined);

  // Request URL matches the documented REST call exactly: the model ID keeps
  // its literal "@cf/..." path (no percent-encoding of "@" or "/").
  assert.ok(lastRequest);
  assert.equal(
    lastRequest.url,
    `https://api.cloudflare.com/client/v4/accounts/${DUMMY_ACCOUNT}/ai/run/@cf/black-forest-labs/flux-1-schnell`,
  );
  assert.equal(lastRequest.headers["Authorization"], `Bearer ${DUMMY_TOKEN}`);
  const body = JSON.parse(lastRequest.body) as { prompt?: string };
  assert.ok(body.prompt?.includes("a product photo"));
  assert.equal(fetchCallCount, 1);
});

test("Cloudflare bad token (401) gives a clear provider_error about the token", async () => {
  configureCloudflare();
  mockFetchResponse(401, '{"success":false,"errors":[{"code":1000,"message":"Invalid token"}]}');

  try {
    await generateImage({ prompt: "a product photo" });
    assert.fail("Should have thrown");
  } catch (error) {
    assert.ok(error instanceof AiError);
    assert.equal(error.code, "provider_error");
    assert.ok(error.message.includes("token"));
    assert.ok(error.message.includes("CLOUDFLARE_API_TOKEN"));
  }
  assert.equal(fetchCallCount, 1);
});

test("Cloudflare used-up daily limit (429) gives the rate-limit error", async () => {
  configureCloudflare();
  mockFetchResponse(429, "too many requests");

  try {
    await generateImage({ prompt: "a product photo" });
    assert.fail("Should have thrown");
  } catch (error) {
    assert.ok(error instanceof AiError);
    assert.equal(error.code, "rate_limited");
    assert.ok(error.message.toLowerCase().includes("daily limit"));
  }
  // A daily limit will not fix itself in two seconds — no retries.
  assert.equal(fetchCallCount, 1);
});

test("Cloudflare success:false envelope surfaces the provider error message", async () => {
  configureCloudflare();
  mockFetchResponse(
    200,
    JSON.stringify({
      success: false,
      errors: [{ code: 7007, message: "Requested model is not available" }],
      result: null,
    }),
  );

  try {
    await generateImage({ prompt: "a product photo" });
    assert.fail("Should have thrown");
  } catch (error) {
    assert.ok(error instanceof AiError);
    assert.equal(error.code, "provider_error");
    assert.ok(error.message.includes("Requested model is not available"));
  }
});

test("Cloudflare response without image data gives malformed", async () => {
  configureCloudflare();
  mockFetchResponse(200, JSON.stringify({ success: true, result: {} }));

  try {
    await generateImage({ prompt: "a product photo" });
    assert.fail("Should have thrown");
  } catch (error) {
    assert.ok(error instanceof AiError);
    assert.equal(error.code, "malformed");
  }
});

test("Cloudflare reference images are not sent and the user is told (never silent)", async () => {
  configureCloudflare();
  mockFetchResponse(
    200,
    JSON.stringify({ success: true, result: { image: "aGVsbG8=" } }),
  );

  const image = await generateImage({
    prompt: "a product photo",
    referenceImages: [{ mimeType: "image/png", base64: "REFBASE64DATA" }],
  });

  assert.ok(image.notice);
  assert.ok(image.notice.toLowerCase().includes("reference image"));
  assert.ok(image.notice.includes("text-to-image"));
  // The reference data must not appear anywhere in the request body.
  assert.ok(lastRequest);
  assert.ok(!lastRequest.body.includes("REFBASE64DATA"));
});

test("SNAPBRIEF_CLOUDFLARE_IMAGE_MODEL overrides the Cloudflare model", async () => {
  configureCloudflare();
  process.env["SNAPBRIEF_CLOUDFLARE_IMAGE_MODEL"] = "@cf/custom/test-model";
  mockFetchResponse(200, JSON.stringify({ success: true, result: { image: "aGVsbG8=" } }));

  const image = await generateImage({ prompt: "a product photo" });
  assert.equal(image.model, "@cf/custom/test-model");
  assert.equal(
    lastRequest?.url,
    `https://api.cloudflare.com/client/v4/accounts/${DUMMY_ACCOUNT}/ai/run/@cf/custom/test-model`,
  );
});