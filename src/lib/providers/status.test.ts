/**
 * Tests for provider status honesty and model defaults/overrides.
 * Env vars are manipulated in memory only and always restored — no secrets
 * are read, printed or committed.
 */

import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import {
  GEMINI_TEXT_MODEL_DIRECT,
  effectiveModel,
  providerStatuses,
} from "./status.server";

const MANAGED_ENV = [
  "GEMINI_API_KEY",
  "LOVABLE_API_KEY",
  "SNAPBRIEF_GEMINI_MODEL",
  "SNAPBRIEF_AI_MODEL",
  "RUNWAY_API_KEY",
  "ELEVENLABS_API_KEY",
  "FIRECRAWL_API_KEY",
  "MUSIC_API_KEY",
] as const;

let saved: Record<string, string | undefined> = {};

beforeEach(() => {
  saved = {};
  for (const name of MANAGED_ENV) {
    saved[name] = process.env[name];
    delete process.env[name];
  }
});

afterEach(() => {
  for (const name of MANAGED_ENV) {
    if (saved[name] === undefined) delete process.env[name];
    else process.env[name] = saved[name];
  }
});

test("default direct Gemini text model is gemini-3.5-flash-lite", () => {
  assert.equal(GEMINI_TEXT_MODEL_DIRECT, "gemini-3.5-flash-lite");
});

test("effectiveModel prefers the SNAPBRIEF override over the default", () => {
  assert.equal(effectiveModel("default-model", "SNAPBRIEF_GEMINI_MODEL"), "default-model");

  process.env["SNAPBRIEF_GEMINI_MODEL"] = "  custom-model  ";
  assert.equal(effectiveModel("default-model", "SNAPBRIEF_GEMINI_MODEL"), "custom-model");

  // Empty/whitespace overrides do not win.
  process.env["SNAPBRIEF_GEMINI_MODEL"] = "   ";
  assert.equal(effectiveModel("default-model", "SNAPBRIEF_GEMINI_MODEL"), "default-model");
});

test("gemini status shows the lite default when GEMINI_API_KEY is set", () => {
  process.env["GEMINI_API_KEY"] = "dummy-in-memory-only";
  const gemini = providerStatuses().find((p) => p.id === "gemini");
  assert.ok(gemini);
  assert.equal(gemini.configured, true);
  assert.equal(gemini.implemented, true);
  assert.equal(gemini.model, "gemini-3.5-flash-lite");
  assert.equal(gemini.activeSecret, "GEMINI_API_KEY");
});

test("SNAPBRIEF_GEMINI_MODEL override is reflected in the gemini status", () => {
  process.env["GEMINI_API_KEY"] = "dummy-in-memory-only";
  process.env["SNAPBRIEF_GEMINI_MODEL"] = "gemini-custom-override";
  const gemini = providerStatuses().find((p) => p.id === "gemini");
  assert.ok(gemini);
  assert.equal(gemini.model, "gemini-custom-override");
});

test("without any key every provider reports not configured and no active secret", () => {
  for (const provider of providerStatuses()) {
    assert.equal(provider.configured, false, `${provider.id} should not be configured`);
    assert.equal(provider.activeSecret, null, `${provider.id} should have no active secret`);
    assert.equal(provider.model, null, `${provider.id} should not advertise a model`);
  }
});

test("unimplemented providers are never marked implemented even when configured", () => {
  process.env["LOVABLE_API_KEY"] = "dummy-in-memory-only";
  process.env["RUNWAY_API_KEY"] = "dummy-in-memory-only";
  process.env["ELEVENLABS_API_KEY"] = "dummy-in-memory-only";
  process.env["FIRECRAWL_API_KEY"] = "dummy-in-memory-only";
  process.env["MUSIC_API_KEY"] = "dummy-in-memory-only";

  for (const provider of providerStatuses()) {
    if (["veo", "runway", "elevenlabs", "research", "music"].includes(provider.id)) {
      assert.equal(provider.implemented, false, `${provider.id} must not claim an implementation`);
    }
  }
});