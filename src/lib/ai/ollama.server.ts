/**
 * Optional local Ollama text provider behind the shared TextProvider interface.
 *
 * Activated only when TEXT_PROVIDER=ollama is set on the server.
 */

import {
  AiError,
  extractJson,
  fetchJsonWithRetry,
  type TextProvider,
  type TextRequest,
} from "./gemini.server";

export const DEFAULT_OLLAMA_BASE_URL = "http://localhost:11434";
export const DEFAULT_OLLAMA_MODEL = "gemma4:e2b";
/** Longer default timeout (5 minutes) for local inference on slower laptops. */
export const OLLAMA_DEFAULT_TIMEOUT_MS = 300_000;

function resolveOllamaTimeoutMs(): number {
  const raw = process.env["SNAPBRIEF_AI_TIMEOUT_MS"];
  if (raw) {
    const parsed = parseInt(raw, 10);
    if (!Number.isNaN(parsed) && parsed > 0) return parsed;
  }
  return OLLAMA_DEFAULT_TIMEOUT_MS;
}

function parseErrorDetail(raw: string): string {
  try {
    const parsed = JSON.parse(raw) as { error?: unknown };
    if (typeof parsed?.error === "string" && parsed.error.trim()) {
      return parsed.error.trim();
    }
  } catch {
    // Non-JSON response body; fall back to raw text.
  }
  return raw.trim();
}

export function ollamaProvider(
  baseUrl = DEFAULT_OLLAMA_BASE_URL,
  model = DEFAULT_OLLAMA_MODEL,
): TextProvider {
  const normalizedBaseUrl = baseUrl.replace(/\/+$/, "");
  const endpoint = `${normalizedBaseUrl}/api/chat`;
  const timeoutMs = resolveOllamaTimeoutMs();

  const provider: TextProvider = {
    id: "ollama",
    model,
    secret: "",
    completeJson: async (request) => extractJson(await call(request, true)),
    completeText: (request) => call(request, false),
  };

  async function call(
    { system, prompt, images, temperature }: TextRequest,
    json: boolean,
  ): Promise<string> {
    const userMessage: { role: "user"; content: string; images?: string[] } = {
      role: "user",
      content: prompt,
    };
    if (images && images.length > 0) {
      userMessage.images = images.map((image) => image.base64);
    }

    let response: Response;
    try {
      response = await fetchJsonWithRetry(
        endpoint,
        {},
        {
          model,
          stream: false,
          messages: [{ role: "system", content: system }, userMessage],
          options: { temperature: temperature ?? 0.7 },
          ...(json ? { format: "json" } : {}),
        },
        timeoutMs,
        1,
      );
    } catch (error) {
      if (error instanceof AiError && error.code === "timeout") {
        throw new AiError(
          "timeout",
          `Ollama request timed out after ${timeoutMs}ms for model "${model}". Slow laptops may need a higher SNAPBRIEF_AI_TIMEOUT_MS or a smaller model.`,
        );
      }
      if (error instanceof AiError && error.code === "network") {
        throw new AiError(
          "network",
          `Could not reach Ollama at ${normalizedBaseUrl}. Make sure Ollama is running locally (ollama serve).`,
        );
      }
      throw error;
    }

    if (!response.ok) {
      const rawBody = await response.text().catch(() => "");
      const detail = parseErrorDetail(rawBody);
      const isMissingModel =
        response.status === 404 ||
        /not found/i.test(detail) ||
        /pull/i.test(detail);
      if (isMissingModel) {
        throw new AiError(
          "provider_error",
          `Ollama model "${model}" is missing or not pulled. Run \`ollama pull ${model}\` and try again.`,
        );
      }
      throw new AiError(
        "provider_error",
        `Ollama error (${response.status}): ${detail.slice(0, 300) || response.statusText}`,
      );
    }

    const payload = (await response.json().catch(() => null)) as {
      model?: string;
      message?: { content?: string };
      error?: string;
    } | null;

    if (payload?.error) {
      const isMissingModel = /not found/i.test(payload.error);
      throw new AiError(
        "provider_error",
        isMissingModel
          ? `Ollama model "${model}" is missing or not pulled. Run \`ollama pull ${model}\` and try again.`
          : `Ollama error: ${payload.error}`,
      );
    }

    if (typeof payload?.model === "string" && payload.model.trim()) {
      provider.model = payload.model.trim();
    }

    const text = payload?.message?.content ?? "";
    if (!text.trim()) {
      throw new AiError("malformed", "Ollama returned an empty response.");
    }
    return text;
  }

  return provider;
}
