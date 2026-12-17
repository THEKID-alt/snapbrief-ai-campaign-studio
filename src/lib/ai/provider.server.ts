/**
 * Server-side AI provider abstraction.
 *
 * The rest of the app never talks to a model directly — it asks for a provider
 * and calls `completeJson`. Swapping providers/models later means adding one
 * implementation here, nothing else changes.
 */

export type AiCompletionRequest = {
  system: string;
  prompt: string;
  /** Soft hint for the provider; implementations may ignore it. */
  maxOutputTokens?: number;
};

export type AiProvider = {
  id: string;
  model: string;
  /** Returns parsed JSON produced by the model. */
  completeJson: (request: AiCompletionRequest) => Promise<unknown>;
};

export type AiErrorCode =
  "no_provider" | "rate_limited" | "payment_required" | "network" | "malformed" | "provider_error" | "timeout";

export class AiError extends Error {
  code: AiErrorCode;
  constructor(code: AiErrorCode, message: string) {
    super(message);
    this.name = "AiError";
    this.code = code;
  }
}

const GATEWAY_URL = "https://ai.gateway.lovable.dev/v1/chat/completions";
const DEFAULT_MODEL = "google/gemini-3.5-flash";

function extractJson(raw: string): unknown {
  const trimmed = raw
    .trim()
    .replace(/^```(?:json)?/i, "")
    .replace(/```$/, "");
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(trimmed.slice(start, end + 1));
      } catch {
        /* fall through */
      }
    }
    throw new AiError("malformed", "The AI response could not be parsed as JSON.");
  }
}

function createLovableGatewayProvider(apiKey: string, model = DEFAULT_MODEL): AiProvider {
  return {
    id: "lovable-ai-gateway",
    model,
    async completeJson({ system, prompt }) {
      let response: Response;
      try {
        response = await fetch(GATEWAY_URL, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Lovable-API-Key": apiKey,
          },
          body: JSON.stringify({
            model,
            response_format: { type: "json_object" },
            messages: [
              { role: "system", content: system },
              { role: "user", content: prompt },
            ],
          }),
        });
      } catch (error) {
        throw new AiError("network", `Could not reach the AI service: ${String(error)}`);
      }

      if (response.status === 429) {
        throw new AiError("rate_limited", "AI rate limit reached. Please try again shortly.");
      }
      if (response.status === 402) {
        throw new AiError(
          "payment_required",
          "AI credits are exhausted for this workspace. Add credits to continue generating.",
        );
      }
      if (!response.ok) {
        const detail = await response.text().catch(() => "");
        throw new AiError(
          "provider_error",
          `AI provider error (${response.status}). ${detail.slice(0, 300)}`,
        );
      }

      const payload = (await response.json().catch(() => null)) as {
        choices?: Array<{ message?: { content?: string } }>;
      } | null;
      const content = payload?.choices?.[0]?.message?.content;
      if (!content) {
        throw new AiError("malformed", "The AI service returned an empty response.");
      }
      return extractJson(content);
    },
  };
}

/**
 * Resolves the configured provider. Returns null when no API key is present —
 * callers then fall back to clearly labelled demo data.
 */
export function resolveAiProvider(): AiProvider | null {
  const apiKey = process.env["LOVABLE_API_KEY"];
  if (!apiKey) return null;
  const model = process.env["SNAPBRIEF_AI_MODEL"] || DEFAULT_MODEL;
  return createLovableGatewayProvider(apiKey, model);
}
