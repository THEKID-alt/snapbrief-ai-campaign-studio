/**
 * Tests for fetchJsonWithRetry retry behavior.
 * Mocks globalThis.fetch to verify 429/503 retry logic.
 */

import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { AiError } from "./provider.server";
import { fetchJsonWithRetry, BASE_RETRY_DELAY_MS, MAX_RETRIES } from "./gemini.server";

const originalFetch = globalThis.fetch;

function resetFetch() {
  globalThis.fetch = originalFetch;
}

let fetchCallCount = 0;

function createMockFetch(responses: Array<{ status: number; body?: string }>) {
  let callIndex = 0;
  globalThis.fetch = async (_url: string | URL | Request, _options?: RequestInit) => {
    fetchCallCount++;
    const response = responses[Math.min(callIndex, Math.max(0, responses.length - 1))];
    callIndex++;
    return new Response(response?.body ?? "", { status: response?.status ?? 200 });
  };
}

beforeEach(() => {
  fetchCallCount = 0;
  resetFetch();
});

afterEach(() => {
  resetFetch();
});

test("fetchJsonWithRetry: 429 on every attempt rejects with AiError rate_limited, fetch called 3 times", async () => {
  createMockFetch([
    { status: 429, body: "Rate limited" },
    { status: 429, body: "Rate limited" },
    { status: 429, body: "Rate limited" },
  ]);

  try {
    await fetchJsonWithRetry("https://api.test", {}, {}, 10000, 2);
    assert.fail("Should have thrown");
  } catch (error) {
    assert.ok(error instanceof AiError);
    assert.equal(error.code, "rate_limited");
    assert.ok(error.message.includes("429"));
    assert.equal(fetchCallCount, 3); // initial + 2 retries
  }
});

test("fetchJsonWithRetry: 503 then 200 resolves with status 200 after 2 calls", async () => {
  createMockFetch([
    { status: 503, body: "Service unavailable" },
    { status: 200, body: JSON.stringify({ data: "ok" }) },
  ]);

  const result = await fetchJsonWithRetry("https://api.test", {}, {}, 10000, 2);
  assert.equal(result.status, 200);
  const json = await result.json();
  assert.deepEqual(json, { data: "ok" });
  assert.equal(fetchCallCount, 2);
});

test("fetchJsonWithRetry: 503 on every attempt rejects with AiError provider_error", async () => {
  createMockFetch([
    { status: 503, body: "Service unavailable" },
    { status: 503, body: "Service unavailable" },
    { status: 503, body: "Service unavailable" },
  ]);

  try {
    await fetchJsonWithRetry("https://api.test", {}, {}, 10000, 2);
    assert.fail("Should have thrown");
  } catch (error) {
    assert.ok(error instanceof AiError);
    assert.equal(error.code, "provider_error");
    assert.ok(error.message.includes("503"));
    assert.equal(fetchCallCount, 3);
  }
});

test("fetchJsonWithRetry: fetch throwing ECONNREFUSED on every attempt rejects with AiError network", async () => {
  globalThis.fetch = async () => {
    fetchCallCount++;
    throw new Error("ECONNREFUSED");
  };

  try {
    await fetchJsonWithRetry("https://api.test", {}, {}, 10000, 2);
    assert.fail("Should have thrown");
  } catch (error) {
    assert.ok(error instanceof AiError);
    assert.equal(error.code, "network");
    assert.ok(error.message.includes("Could not reach the AI service"));
    assert.equal(fetchCallCount, 3); // initial + 2 retries
  }
});

test("fetchJsonWithRetry: non-retryable 500 returns response (no retry), caller must check .ok", async () => {
  createMockFetch([{ status: 500, body: "Internal server error" }]);

  const result = await fetchJsonWithRetry("https://api.test", {}, {}, 10000, 2);
  assert.equal(result.status, 500);
  assert.equal(fetchCallCount, 1); // no retry for non-retryable status
});