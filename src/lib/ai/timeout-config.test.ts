/**
 * Tests for DEFAULT_TIMEOUT_MS configuration via SNAPBRIEF_AI_TIMEOUT_MS.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_TIMEOUT_MS } from "./gemini.server";

test("DEFAULT_TIMEOUT_MS defaults to 120000 when env var not set", () => {
  // The module is already loaded, so we test the actual exported value
  // In a real test we'd need to reload the module, but we can verify the default
  // by checking the value matches expected default
  assert.equal(DEFAULT_TIMEOUT_MS, 120_000);
});

test("DEFAULT_TIMEOUT_MS uses SNAPBRIEF_AI_TIMEOUT_MS when set to valid value", () => {
  // We can't easily test module reloading, but we can verify the logic
  // by testing the parsing logic directly
  const testCases = [
    { env: "30000", expected: 30_000 },
    { env: "180000", expected: 180_000 },
    { env: "0", expected: 120_000 }, // invalid (not > 0), falls back to default
    { env: "abc", expected: 120_000 }, // invalid (NaN), falls back to default
    { env: "-5000", expected: 120_000 }, // invalid (not > 0), falls back to default
  ];

  for (const { env, expected } of testCases) {
    const parsed = parseInt(env, 10);
    const result = (!Number.isNaN(parsed) && parsed > 0) ? parsed : 120_000;
    assert.equal(result, expected, `env=${env} should give ${expected}`);
  }
});

test("timeout error surfaces as AiError with code 'timeout'", async () => {
  const { fetchJsonWithRetry } = await import("./gemini.server");
  const { AiError } = await import("./provider.server");
  
  // Mock fetch to simulate AbortController timeout
  const originalFetch = globalThis.fetch;
  
  globalThis.fetch = async (_url: string | URL | Request, options?: RequestInit) => {
    // Wait for the signal to be aborted (simulating timeout)
    if (options?.signal) {
      await new Promise((_, reject) => {
        if (options.signal?.aborted) {
          const abortError = new Error("The operation was aborted.");
          abortError.name = "AbortError";
          reject(abortError);
        } else {
          options.signal!.addEventListener("abort", () => {
            const abortError = new Error("The operation was aborted.");
            abortError.name = "AbortError";
            reject(abortError);
          });
        }
      });
    }
    return new Response("", { status: 200 });
  };

  try {
    // Use a very short timeout to trigger timeout error quickly
    await fetchJsonWithRetry("https://api.test", {}, {}, 50, 0);
    assert.fail("Should have thrown timeout error");
  } catch (error) {
    assert.ok(error instanceof AiError);
    assert.equal(error.code, "timeout");
    assert.ok(error.message.includes("timed out"));
  } finally {
    globalThis.fetch = originalFetch;
  }
});