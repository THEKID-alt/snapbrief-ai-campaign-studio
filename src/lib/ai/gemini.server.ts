/**
 * Unified server-side text/reasoning provider (Gemini).
 *
 * Two transports are supported, in priority order:
 *   1. GEMINI_API_KEY  -> Google Generative Language API directly
 *   2. LOVABLE_API_KEY -> managed Lovable AI gateway (OpenAI-compatible)
 *
 * When neither secret exists, `resolveTextProvider()` returns null and callers
 * must surface NOT CONFIGURED (or fall back to clearly labelled demo data).
 */

import { AiError } from "./provider.server";
import { GEMINI_TEXT_MODEL, GEMINI_TEXT_MODEL_DIRECT } from "../providers/status.server";
import { extractJson } from "./json";
import {
  DEFAULT_OLLAMA_BASE_URL,
  DEFAULT_OLLAMA_MODEL,
  ollamaProvider,
} from "./ollama.server";

export { AiError } from "./provider.server";
export { extractJson } from "./json";

export type ImagePart = { mimeType: string; base64: string };

export type TextRequest = {
  system: string;
  prompt: string;
  images?: ImagePart[];
  /** Higher for creative work, lower for analysis. */
  temperature?: number;
};

export type TextProvider = {
  id: "gemini-direct" | "lovable-gateway" | "ollama";
  model: string;
  secret: string;
  completeJson: (request: TextRequest) => Promise<unknown>;
  completeText: (request: TextRequest) => Promise<string>;
};

const GATEWAY_CHAT = "https://ai.gateway.lovable.dev/v1/chat/completions";

/** Default timeout for AI provider requests (ms). Override with SNAPBRIEF_AI_TIMEOUT_MS. */
export const DEFAULT_TIMEOUT_MS = (() => {
  const envValue = process.env["SNAPBRIEF_AI_TIMEOUT_MS"];
  if (envValue) {
    const parsed = parseInt(envValue, 10);
    if (!Number.isNaN(parsed) && parsed > 0) return parsed;
  }
  return 120_000;
})();

/** Maximum retries for transient errors. */
export const MAX_RETRIES = 2;

/** Base delay for exponential backoff (ms). */
export const BASE_RETRY_DELAY_MS = 1_000;

function env(name: string): string | undefined {
  const value = process.env[name];
  return value && value.trim().length > 0 ? value.trim() : undefined;
}

/**
 * Replaces known secret values with "[redacted]" in text that could surface in
 * error messages or logs. Secrets are only compared in memory — the values are
 * never logged, stored or printed. Strings shorter than 8 characters are not
 * treated as secrets, to avoid mangling ordinary words.
 */
export function redactSecrets(text: string, secrets: Array<string | undefined>): string {
  let out = text;
  for (const secret of secrets) {
    if (secret && secret.length >= 8) {
      out = out.split(secret).join("[redacted]");
    }
  }
  return out;
}

/** Rebuilds an error with secret values redacted from its message. */
function withRedactedSecret(error: unknown, secret: string | undefined): unknown {
  if (error instanceof AiError) {
    return new AiError(error.code, redactSecrets(error.message, [secret]));
  }
  if (error instanceof Error) {
    const message = redactSecrets(error.message, [secret]);
    if (message === error.message) return error;
    const redacted = new Error(message);
    redacted.name = error.name;
    return redacted;
  }
  return error;
}

export function assertGatewayOk(status: number, detail: string): void {
  if (status === 429) {
    throw new AiError("rate_limited", "AI rate limit reached. Please wait a moment and try again.");
  }
  if (status === 402) {
    throw new AiError(
      "payment_required",
      "AI credits are exhausted for this workspace. Add credits to continue generating.",
    );
  }
  if (status === 401 || status === 403) {
    throw new AiError(
      "provider_error",
      `The AI provider rejected the request (${status}). Check the configured API key. ${detail.slice(0, 200)}`,
    );
  }
  throw new AiError("provider_error", `AI provider error (${status}). ${detail.slice(0, 300)}`);
}

/**
 * Fetches JSON with timeout and retry logic for transient errors.
 * Retries on network errors, 429 (rate limited), and 503 (service unavailable).
 */
export async function fetchJsonWithRetry(
  url: string,
  headers: Record<string, string>,
  body: unknown,
  timeoutMs: number,
  retries: number,
): Promise<Response> {
  let lastError: Error | undefined;

  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      // Retry on rate limit (429) or service unavailable (503)
      if (response.status === 429 || response.status === 503) {
        const detail = await response.text().catch(() => "");
        const code = response.status === 429 ? "rate_limited" : "provider_error";
        lastError = new AiError(code, `AI provider returned ${response.status}: ${detail.slice(0, 300)}`);

        // If this is the last attempt, throw
        if (attempt === retries) {
          throw lastError;
        }

        // Exponential backoff before retry
        const delay = BASE_RETRY_DELAY_MS * Math.pow(2, attempt);
        await new Promise((resolve) => setTimeout(resolve, delay));
        continue;
      }

      return response;
    } catch (error) {
      clearTimeout(timeoutId);

      // If it's already an AiError (from 429/503 on final attempt), rethrow unchanged
      if (error instanceof AiError) {
        throw error;
      }

      lastError = error instanceof Error ? error : new Error(String(error));

      // Don't retry on abort (timeout) or non-network errors
      if (lastError.name === "AbortError") {
        throw new AiError("timeout", `AI request timed out after ${timeoutMs}ms.`);
      }

      // If this is the last attempt, throw
      if (attempt === retries) {
        throw new AiError("network", `Could not reach the AI service after ${retries + 1} attempts: ${lastError.message}`);
      }

      // Exponential backoff before retry
      const delay = BASE_RETRY_DELAY_MS * Math.pow(2, attempt);
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }

  throw lastError ?? new AiError("network", "Could not reach the AI service.");
}

function directProvider(apiKey: string, model: string): TextProvider {
  const call = async ({ system, prompt, images, temperature }: TextRequest, json: boolean) => {
    const parts: unknown[] = [{ text: prompt }];
    for (const image of images ?? []) {
      parts.push({ inline_data: { mime_type: image.mimeType, data: image.base64 } });
    }
    let response: Response;
    try {
      response = await fetchJsonWithRetry(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        // The key travels in a header only. URLs leak into logs, proxies and
        // error messages, so the key must never appear in one.
        { "x-goog-api-key": apiKey },
        {
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: "user", parts }],
          generationConfig: {
            temperature: temperature ?? 0.7,
            ...(json ? { responseMimeType: "application/json" } : {}),
          },
        },
        DEFAULT_TIMEOUT_MS,
        MAX_RETRIES,
      );
    } catch (error) {
      throw withRedactedSecret(error, apiKey);
    }
    if (!response.ok) {
      const detail = redactSecrets(await response.text().catch(() => ""), [apiKey]);
      assertGatewayOk(response.status, detail);
    }
    const payload = (await response.json().catch(() => null)) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    } | null;
    const text = payload?.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
    if (!text.trim()) throw new AiError("malformed", "The AI service returned an empty response.");
    return text;
  };

  return {
    id: "gemini-direct",
    model,
    secret: "GEMINI_API_KEY",
    completeJson: async (request) => extractJson(await call(request, true)),
    completeText: (request) => call(request, false),
  };
}

function gatewayProvider(apiKey: string, model: string): TextProvider {
  const call = async ({ system, prompt, images, temperature }: TextRequest, json: boolean) => {
    const content: unknown[] = [{ type: "text", text: prompt }];
    for (const image of images ?? []) {
      content.push({
        type: "image_url",
        image_url: { url: `data:${image.mimeType};base64,${image.base64}` },
      });
    }
    let response: Response;
    try {
      response = await fetchJsonWithRetry(
        GATEWAY_CHAT,
        // Header-only auth; the key never appears in a URL.
        { "Lovable-API-Key": apiKey },
        {
          model,
          temperature: temperature ?? 0.7,
          ...(json ? { response_format: { type: "json_object" } } : {}),
          messages: [
            { role: "system", content: system },
            { role: "user", content: images?.length ? content : prompt },
          ],
        },
        DEFAULT_TIMEOUT_MS,
        MAX_RETRIES,
      );
    } catch (error) {
      throw withRedactedSecret(error, apiKey);
    }
    if (!response.ok) {
      const detail = redactSecrets(await response.text().catch(() => ""), [apiKey]);
      assertGatewayOk(response.status, detail);
    }
    const payload = (await response.json().catch(() => null)) as {
      choices?: Array<{ message?: { content?: string } }>;
    } | null;
    const text = payload?.choices?.[0]?.message?.content ?? "";
    if (!text.trim()) throw new AiError("malformed", "The AI service returned an empty response.");
    return text;
  };

  return {
    id: "lovable-gateway",
    model,
    secret: "LOVABLE_API_KEY",
    completeJson: async (request) => extractJson(await call(request, true)),
    completeText: (request) => call(request, false),
  };
}

export function resolveTextProvider(): TextProvider | null {
  if (env("TEXT_PROVIDER")?.toLowerCase() === "ollama") {
    return ollamaProvider(
      env("OLLAMA_BASE_URL") ?? DEFAULT_OLLAMA_BASE_URL,
      env("OLLAMA_MODEL") ?? DEFAULT_OLLAMA_MODEL,
    );
  }
  const direct = env("GEMINI_API_KEY");
  if (direct)
    return directProvider(direct, env("SNAPBRIEF_GEMINI_MODEL") ?? GEMINI_TEXT_MODEL_DIRECT);
  const gateway = env("LOVABLE_API_KEY");
  if (gateway) return gatewayProvider(gateway, env("SNAPBRIEF_AI_MODEL") ?? GEMINI_TEXT_MODEL);
  return null;
}

export function requireTextProvider(): TextProvider {
  const provider = resolveTextProvider();
  if (!provider) {
    throw new AiError(
      "no_provider",
      "NOT CONFIGURED: no reasoning provider. Add GEMINI_API_KEY or LOVABLE_API_KEY in Project Settings → Secrets.",
    );
  }
  return provider;
}
