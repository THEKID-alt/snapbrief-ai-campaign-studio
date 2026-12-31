/**
 * Tests for the optional local Ollama text provider (fetch mocked).
 */

import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { AiError, DEFAULT_TIMEOUT_MS, resolveTextProvider } from "./gemini.server";
import {
  DEFAULT_OLLAMA_BASE_URL,
  DEFAULT_OLLAMA_MODEL,
  OLLAMA_DEFAULT_TIMEOUT_MS,
  ollamaProvider,
} from "./ollama.server";

const originalFetch = globalThis.fetch;

const MANAGED_ENV = [
  "TEXT_PROVIDER",
  "OLLAMA_BASE_URL",
  "OLLAMA_MODEL",
  "GEMINI_API_KEY",
  "LOVABLE_API_KEY",
  "SNAPBRIEF_AI_TIMEOUT_MS",
] as const;

let saved: Record<string, string | undefined> = {};

beforeEach(() => {
  saved = {};
  for (const name of MANAGED_ENV) {
    saved[name] = process.env[name];
    delete process.env[name];
  }
  globalThis.fetch = originalFetch;
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  for (const name of MANAGED_ENV) {
    if (saved[name] === undefined) delete process.env[name];
    else process.env[name] = saved[name];
  }
});

test("without TEXT_PROVIDER=ollama, resolveTextProvider keeps existing Gemini behaviour", () => {
  process.env["OLLAMA_BASE_URL"] = "http://localhost:11434";
  process.env["OLLAMA_MODEL"] = "gemma4:e2b";
  assert.equal(resolveTextProvider(), null);

  process.env["GEMINI_API_KEY"] = "dummy-gemini-key-not-real";
  const provider = resolveTextProvider();
  assert.ok(provider);
  assert.equal(provider.id, "gemini-direct");
});

test("TEXT_PROVIDER=ollama resolves Ollama provider with defaults and labels actual model", async () => {
  process.env["TEXT_PROVIDER"] = "ollama";

  let capturedUrl = "";
  let capturedBody: Record<string, unknown> | null = null;
  globalThis.fetch = async (url: string | URL | Request, options?: RequestInit) => {
    capturedUrl = typeof url === "string" ? url : url.toString();
    capturedBody = JSON.parse(String(options?.body ?? "{}")) as Record<string, unknown>;
    return new Response(
      JSON.stringify({
        model: "gemma4:e2b-q4_K_M",
        message: { role: "assistant", content: '{"headline":"Fresh roast"}' },
      }),
      { status: 200 },
    );
  };

  const provider = resolveTextProvider();
  assert.ok(provider);
  assert.equal(provider.id, "ollama");
  assert.equal(provider.model, DEFAULT_OLLAMA_MODEL);

  const result = await provider.completeJson({
    system: "Be concise.",
    prompt: "Write JSON.",
    temperature: 0.4,
  });

  assert.equal(capturedUrl, `${DEFAULT_OLLAMA_BASE_URL}/api/chat`);
  assert.equal(capturedBody?.["model"], DEFAULT_OLLAMA_MODEL);
  assert.equal(capturedBody?.["stream"], false);
  assert.equal(capturedBody?.["format"], "json");
  assert.deepEqual(result, { headline: "Fresh roast" });
  assert.equal(provider.model, "gemma4:e2b-q4_K_M");
});

test("OLLAMA_BASE_URL and OLLAMA_MODEL override defaults and completeText omits json format", async () => {
  process.env["TEXT_PROVIDER"] = "ollama";
  process.env["OLLAMA_BASE_URL"] = "http://127.0.0.1:11435/";
  process.env["OLLAMA_MODEL"] = "llama3.2:3b";

  let capturedUrl = "";
  let capturedBody: Record<string, unknown> | null = null;
  globalThis.fetch = async (url: string | URL | Request, options?: RequestInit) => {
    capturedUrl = typeof url === "string" ? url : url.toString();
    capturedBody = JSON.parse(String(options?.body ?? "{}")) as Record<string, unknown>;
    return new Response(
      JSON.stringify({
        model: "llama3.2:3b",
        message: { role: "assistant", content: "Plain text reply" },
      }),
      { status: 200 },
    );
  };

  const provider = resolveTextProvider();
  assert.ok(provider);
  const text = await provider.completeText({ system: "sys", prompt: "hi" });

  assert.equal(capturedUrl, "http://127.0.0.1:11435/api/chat");
  assert.equal(capturedBody?.["model"], "llama3.2:3b");
  assert.equal(capturedBody?.["format"], undefined);
  assert.equal(text, "Plain text reply");
});

test("clear error when Ollama is not running", async () => {
  globalThis.fetch = async () => {
    throw new TypeError("fetch failed: ECONNREFUSED");
  };

  const provider = ollamaProvider("http://localhost:11434", "gemma4:e2b");
  await assert.rejects(
    () => provider.completeJson({ system: "s", prompt: "p" }),
    (error: unknown) => {
      assert.ok(error instanceof AiError);
      assert.equal(error.code, "network");
      assert.match(error.message, /Could not reach Ollama/i);
      assert.match(error.message, /ollama serve/i);
      return true;
    },
  );
});

test("clear error when Ollama model is missing", async () => {
  globalThis.fetch = async () =>
    new Response(JSON.stringify({ error: "model 'gemma4:e2b' not found" }), { status: 404 });

  const provider = ollamaProvider("http://localhost:11434", "gemma4:e2b");
  await assert.rejects(
    () => provider.completeJson({ system: "s", prompt: "p" }),
    (error: unknown) => {
      assert.ok(error instanceof AiError);
      assert.equal(error.code, "provider_error");
      assert.match(error.message, /gemma4:e2b/);
      assert.match(error.message, /ollama pull gemma4:e2b/);
      return true;
    },
  );
});

test("Ollama allows a longer default timeout for slow laptops", () => {
  assert.ok(OLLAMA_DEFAULT_TIMEOUT_MS > DEFAULT_TIMEOUT_MS);
  assert.equal(OLLAMA_DEFAULT_TIMEOUT_MS, 300_000);
});
