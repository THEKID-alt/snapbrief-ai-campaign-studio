/**
 * Shared JSON extraction utility for AI responses.
 * Handles markdown fences, trailing text, and multiple JSON objects.
 */

import { AiError } from "./provider.server";

export function extractJson(raw: string): unknown {
  const trimmed = raw
    .trim()
    .replace(/^```(?:json)?/i, "")
    .replace(/```$/, "")
    .trim();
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