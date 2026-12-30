/**
 * Tests that API keys are never placed in request URLs and that secret values
 * are redacted from error messages. Mocks globalThis.fetch — no real API
 * calls, no credits spent. Env vars are manipulated in memory only and always
 * restored — real keys are never read, printed or committed.
 */

import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { AiError } from "./provider.server";
import { redactSecrets, resolveTextProvider } from "./gemini.server";

const originalFetch = globalThis.fetch;

/** In-memory placeholders only — never real keys. */
const DUMMY_GEMINI = "dummy-gemini-key-not-real";
const DUMMY_GATEWAY = "dummy-gateway-key-not-real";

const MANAGED_ENV = [
  "GEMINI_API_KEY",
  "LOVABLE_API_KEY",
  "SNAPBRIEF_GEMINI_MODEL",
  "SNAPBRIEF_AI_MODEL",
] as const;

let saved: Record<string, string | undefined> = {};
let captured: { url: string; headers: Record<string, string> } | null = null;

beforeEach(() => {
  saved = {};
  for (const name of MANAGED_ENV) {
    saved[name] = process.env[name];
    delete process.env[name];
  }
  captured = null;
  globalThis.fetch = originalFetch;
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  for (const name of MANAGED_ENV) {
    if (saved[name] === undefined) delete process.env[name];
    else process.env[name] = saved[name];
  }
});

function captureFetch(body: string, status = 200) {
  globalThis.fetch = async (url: string | URL | Request, options?: RequestInit) => {
    captured = {
      url: typeof url === "string" ? url : url.toString(),
      headers: (options?.headers ?? {}) as Record<string, string>,
    };
    return new Response(body, { status });
  };
}

const geminiSuccess = JSON.stringify({
  candidates: [{ content: { parts: [{ text: '{"ok":true}' }] } }],
});
const gatewaySuccess = JSON.stringify({
  choices: [{ message: { content: '{"ok":true}' } }],
});

test("redactSecrets replaces known secret values with [redacted]", () => {
  const out = redactSecrets(`failed for key ${DUMMY_GEMINI} and other text`, [DUMMY_GEMINI]);
  assert.ok(!out.includes(DUMMY_GEMINI));
  assert.ok(out.includes("[redacted]"));
  assert.ok(out.includes("other text"));
});

test("redactSecrets ignores short strings so ordinary words are not mangled", () => {
  assert.equal(redactSecrets("abc", ["abc"]), "abc");
  assert.equal(redactSecrets("nothing to hide", [undefined]), "nothing to hide");
});

test("direct Gemini provider sends the key in the x-goog-api-key header, never in the URL", async () => {
  process.env["GEMINI_API_KEY"] = DUMMY_GEMINI;
  captureFetch(geminiSuccess);

  const provider = resolveTextProvider();
  assert.ok(provider);
  assert.equal(provider.id, "gemini-direct");
  const result = await provider.completeJson({ system: "s", prompt: "p" });

  assert.ok(captured);
  assert.ok(!captured.url.includes(DUMMY_GEMINI), "URL must not contain the API key");
  assert.ok(!captured.url.includes("key="), "URL must not contain a key query parameter");
  assert.equal(captured.headers["x-goog-api-key"], DUMMY_GEMINI);
  assert.deepEqual(result, { ok: true });
});

test("direct Gemini provider redacts the key from provider error details", async () => {
  process.env["GEMINI_API_KEY"] = DUMMY_GEMINI;
  captureFetch(`error echoing ${DUMMY_GEMINI} back`, 400);

  const provider = resolveTextProvider();
  assert.ok(provider);
  try {
    await provider.completeJson({ system: "s", prompt: "p" });
    assert.fail("Should have thrown");
  } catch (error) {
    assert.ok(error instanceof AiError);
    assert.equal(error.code, "provider_error");
    assert.ok(!error.message.includes(DUMMY_GEMINI), "error message must not contain the key");
    assert.ok(error.message.includes("[redacted]"));
  }
});

test("direct Gemini provider redacts the key from transport errors", async () => {
  process.env["GEMINI_API_KEY"] = DUMMY_GEMINI;
  globalThis.fetch = async () => {
    throw new Error(`fetch failed for ${DUMMY_GEMINI}`);
  };

  const provider = resolveTextProvider();
  assert.ok(provider);
  try {
    await provider.completeJson({ system: "s", prompt: "p" });
    assert.fail("Should have thrown");
  } catch (error) {
    assert.ok(error instanceof AiError);
    assert.equal(error.code, "network");
    assert.ok(!error.message.includes(DUMMY_GEMINI), "error message must not contain the key");
  }
});

test("gateway provider sends the key in the Lovable-API-Key header, never in the URL", async () => {
  process.env["LOVABLE_API_KEY"] = DUMMY_GATEWAY;
  captureFetch(gatewaySuccess);

  const provider = resolveTextProvider();
  assert.ok(provider);
  assert.equal(provider.id, "lovable-gateway");
  const result = await provider.completeJson({ system: "s", prompt: "p" });

  assert.ok(captured);
  assert.ok(!captured.url.includes(DUMMY_GATEWAY), "URL must not contain the API key");
  assert.ok(!captured.url.includes("key="), "URL must not contain a key query parameter");
  assert.equal(captured.headers["Lovable-API-Key"], DUMMY_GATEWAY);
  assert.deepEqual(result, { ok: true });
});

test("gateway provider redacts the key from provider error details", async () => {
  process.env["LOVABLE_API_KEY"] = DUMMY_GATEWAY;
  captureFetch(`unauthorized ${DUMMY_GATEWAY}`, 401);

  const provider = resolveTextProvider();
  assert.ok(provider);
  try {
    await provider.completeJson({ system: "s", prompt: "p" });
    assert.fail("Should have thrown");
  } catch (error) {
    assert.ok(error instanceof AiError);
    assert.equal(error.code, "provider_error");
    assert.ok(!error.message.includes(DUMMY_GATEWAY), "error message must not contain the key");
    assert.ok(error.message.includes("[redacted]"));
  }
});