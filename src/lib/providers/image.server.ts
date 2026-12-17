/**
 * Real image generation through the configured Gemini image model.
 *
 * Transport: the managed Lovable AI gateway image endpoint. If no credential is
 * available the caller gets a NOT CONFIGURED error — never fake media.
 */

import { AiError } from "../ai/provider.server";
import { GEMINI_IMAGE_MODEL } from "./status.server";

export type GeneratedImage = {
  base64: string;
  mimeType: string;
  provider: string;
  model: string;
};

const ENDPOINT = "https://ai.gateway.lovable.dev/v1/images/generations";

/** Default timeout for image generation requests (ms). */
const IMAGE_TIMEOUT_MS = 120_000;

/** Maximum retries for transient errors. */
const IMAGE_MAX_RETRIES = 2;

/** Base delay for exponential backoff (ms). */
const IMAGE_BASE_RETRY_DELAY_MS = 2_000;

function env(name: string): string | undefined {
  const value = process.env[name];
  return value && value.trim().length > 0 ? value.trim() : undefined;
}

async function fetchJsonWithRetry(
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
      return response;
    } catch (error) {
      clearTimeout(timeoutId);
      lastError = error instanceof Error ? error : new Error(String(error));

      if (lastError.name === "AbortError") {
        throw new AiError("timeout", `Image request timed out after ${timeoutMs}ms.`);
      }

      if (attempt === retries) {
        throw new AiError("network", `Could not reach the image service after ${retries + 1} attempts: ${lastError.message}`);
      }

      const delay = IMAGE_BASE_RETRY_DELAY_MS * Math.pow(2, attempt);
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }

  throw lastError ?? new AiError("network", "Could not reach the image service.");
}

export function imageProviderConfigured(): boolean {
  return Boolean(env("LOVABLE_API_KEY"));
}

/** Generates one image. Throws AiError("no_provider") when not configured. */
export async function generateImage(args: {
  prompt: string;
  aspectRatio?: string;
  referenceImages?: Array<{ mimeType: string; base64: string }>;
}): Promise<GeneratedImage> {
  const key = env("LOVABLE_API_KEY");
  if (!key) {
    throw new AiError(
      "no_provider",
      "NOT CONFIGURED: image generation needs LOVABLE_API_KEY in Project Settings → Secrets.",
    );
  }

  const model = env("SNAPBRIEF_IMAGE_MODEL") ?? GEMINI_IMAGE_MODEL;
  const instruction = args.aspectRatio
    ? `${args.prompt}\n\nComposition: render in a ${args.aspectRatio} aspect ratio.`
    : args.prompt;

  const content: unknown[] = [{ type: "text", text: instruction }];
  for (const ref of args.referenceImages ?? []) {
    content.push({
      type: "image_url",
      image_url: { url: `data:${ref.mimeType};base64,${ref.base64}` },
    });
  }

  const response = await fetchJsonWithRetry(
    ENDPOINT,
    { Authorization: `Bearer ${key}` },
    {
      model,
      messages: [{ role: "user", content: content.length > 1 ? content : instruction }],
      modalities: ["image", "text"],
    },
    IMAGE_TIMEOUT_MS,
    IMAGE_MAX_RETRIES,
  );

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    if (response.status === 429) {
      throw new AiError("rate_limited", "Image rate limit reached. Try again in a moment.");
    }
    if (response.status === 402) {
      throw new AiError(
        "payment_required",
        "AI credits are exhausted for this workspace, so no image was generated.",
      );
    }
    throw new AiError(
      "provider_error",
      `The image provider returned ${response.status}. ${detail.slice(0, 300)}`,
    );
  }

  const payload = (await response.json().catch(() => null)) as {
    data?: Array<{ b64_json?: string }>;
    error?: { message?: string };
  } | null;

  const b64 = payload?.data?.[0]?.b64_json;
  if (!b64) {
    throw new AiError(
      "malformed",
      payload?.error?.message ?? "The image provider returned no image data.",
    );
  }

  return { base64: b64, mimeType: "image/png", provider: "lovable-gateway", model };
}

/** Decodes base64 into bytes for storage upload (Worker-safe). */
export function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}
