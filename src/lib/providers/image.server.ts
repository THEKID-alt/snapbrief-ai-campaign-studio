/**
 * Real image generation through the configured image provider.
 *
 * Two transports are supported, in priority order:
 *   1. Cloudflare Workers AI  -> @cf/black-forest-labs/flux-1-schnell
 *      (used when BOTH CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN are set;
 *      text-to-image only — reference images cannot be sent to this model)
 *   2. Lovable AI gateway     -> Gemini image model (existing behaviour)
 *
 * When no credential is available the caller gets a NOT CONFIGURED error —
 * never fake media.
 */

import { AiError } from "../ai/provider.server";
import { CLOUDFLARE_IMAGE_MODEL, GEMINI_IMAGE_MODEL } from "./status.server";

export type GeneratedImage = {
  base64: string;
  mimeType: string;
  provider: string;
  model: string;
  /**
   * User-facing note about how the image was produced (for example when the
   * active model could not use supplied reference images). Never silent.
   */
  notice?: string;
};

export type ImageProviderKind = "cloudflare-workers-ai" | "lovable-gateway";

const GATEWAY_ENDPOINT = "https://ai.gateway.lovable.dev/v1/images/generations";

/** Cloudflare Workers AI REST run endpoint (account id is interpolated). */
const CLOUDFLARE_RUN_ENDPOINT = (accountId: string) =>
  `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/run`;

/** Default timeout for image generation requests (ms). */
const IMAGE_TIMEOUT_MS = 120_000;

/** Maximum retries for transient network errors. */
const IMAGE_MAX_RETRIES = 2;

/** Base delay for exponential backoff (ms). */
const IMAGE_BASE_RETRY_DELAY_MS = 2_000;

/**
 * Cloudflare documents the flux-1-schnell prompt as maxLength 2048, so prompts
 * are clamped to that limit before the request is sent.
 */
const CLOUDFLARE_PROMPT_MAX_LENGTH = 2048;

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

/**
 * Which image provider would be used right now, or null when none is
 * configured. Cloudflare Workers AI wins when both of its variables are set;
 * otherwise the Lovable gateway is used (existing behaviour).
 */
export function resolveImageProvider(): ImageProviderKind | null {
  if (env("CLOUDFLARE_ACCOUNT_ID") && env("CLOUDFLARE_API_TOKEN")) return "cloudflare-workers-ai";
  if (env("LOVABLE_API_KEY")) return "lovable-gateway";
  return null;
}

export function imageProviderConfigured(): boolean {
  return resolveImageProvider() !== null;
}

function aspectRatioInstruction(prompt: string, aspectRatio?: string): string {
  return aspectRatio
    ? `${prompt}\n\nComposition: render in a ${aspectRatio} aspect ratio.`
    : prompt;
}

/** Cloudflare Workers AI FLUX.1 [schnell] — text-to-image only. */
async function generateViaCloudflare(
  instruction: string,
  referenceCount: number,
): Promise<GeneratedImage> {
  const accountId = env("CLOUDFLARE_ACCOUNT_ID")!;
  const token = env("CLOUDFLARE_API_TOKEN")!;
  const model = env("SNAPBRIEF_CLOUDFLARE_IMAGE_MODEL") ?? CLOUDFLARE_IMAGE_MODEL;

  // FLUX.1 [schnell] on Workers AI has no image-input parameter, so reference
  // images cannot be sent. Never drop them silently: surface a notice.
  const notice =
    referenceCount > 0
      ? `The configured image model (Cloudflare FLUX.1 [schnell]) is text-to-image only, so ${referenceCount} reference image${referenceCount === 1 ? "" : "s"} were not used for this generation.`
      : undefined;

  // Cloudflare's REST docs use the model ID as a literal path segment
  // ("/ai/run/@cf/black-forest-labs/flux-1-schnell") — the "@" and the
  // slashes inside it must NOT be percent-encoded.
  const response = await fetchJsonWithRetry(
    `${CLOUDFLARE_RUN_ENDPOINT(accountId)}/${model}`,
    { Authorization: `Bearer ${token}` },
    { prompt: instruction.slice(0, CLOUDFLARE_PROMPT_MAX_LENGTH) },
    IMAGE_TIMEOUT_MS,
    IMAGE_MAX_RETRIES,
  );

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    if (response.status === 401 || response.status === 403) {
      throw new AiError(
        "provider_error",
        `Cloudflare rejected the API token (${response.status}). Check CLOUDFLARE_API_TOKEN and its Workers AI permissions in the Cloudflare dashboard. No image was generated.`,
      );
    }
    if (response.status === 429) {
      throw new AiError(
        "rate_limited",
        "Cloudflare Workers AI rate limit or daily limit is used up. Wait for it to reset or check your Cloudflare AI usage. No image was generated.",
      );
    }
    throw new AiError(
      "provider_error",
      `Cloudflare Workers AI returned ${response.status}. ${detail.slice(0, 300)}`,
    );
  }

  const payload = (await response.json().catch(() => null)) as {
    success?: boolean;
    errors?: Array<{ code?: number; message?: string }>;
    result?: { image?: string } | string;
  } | null;

  if (payload?.success === false) {
    const message = payload.errors?.[0]?.message ?? "Cloudflare Workers AI returned an error.";
    throw new AiError("provider_error", `Cloudflare Workers AI error: ${message}`);
  }

  const result = payload?.result;
  const b64 = typeof result === "string" ? result : result?.image;
  if (!b64) {
    throw new AiError("malformed", "Cloudflare Workers AI returned no image data.");
  }

  // Cloudflare documents the flux-1-schnell output as a base64 JPEG.
  return {
    base64: b64,
    mimeType: "image/jpeg",
    provider: "cloudflare-workers-ai",
    model,
    ...(notice ? { notice } : {}),
  };
}

/** Lovable AI gateway — existing Gemini image transport. */
async function generateViaGateway(
  instruction: string,
  referenceImages: Array<{ mimeType: string; base64: string }>,
): Promise<GeneratedImage> {
  const key = env("LOVABLE_API_KEY")!;
  const model = env("SNAPBRIEF_IMAGE_MODEL") ?? GEMINI_IMAGE_MODEL;

  const content: unknown[] = [{ type: "text", text: instruction }];
  for (const ref of referenceImages) {
    content.push({
      type: "image_url",
      image_url: { url: `data:${ref.mimeType};base64,${ref.base64}` },
    });
  }

  const response = await fetchJsonWithRetry(
    GATEWAY_ENDPOINT,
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

/** Generates one image. Throws AiError("no_provider") when not configured. */
export async function generateImage(args: {
  prompt: string;
  aspectRatio?: string;
  referenceImages?: Array<{ mimeType: string; base64: string }>;
}): Promise<GeneratedImage> {
  const provider = resolveImageProvider();
  if (!provider) {
    throw new AiError(
      "no_provider",
      "NOT CONFIGURED: image generation needs LOVABLE_API_KEY, or CLOUDFLARE_ACCOUNT_ID + CLOUDFLARE_API_TOKEN, in Project Settings → Secrets.",
    );
  }

  const instruction = aspectRatioInstruction(args.prompt, args.aspectRatio);
  const references = args.referenceImages ?? [];

  if (provider === "cloudflare-workers-ai") {
    return generateViaCloudflare(instruction, references.length);
  }
  return generateViaGateway(instruction, references);
}

/** Decodes base64 into bytes for storage upload (Worker-safe). */
export function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}