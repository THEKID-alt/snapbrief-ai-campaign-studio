export type UrgencyLevel = "low" | "medium" | "high" | "critical";

export type ReputationResult = {
  urgency: UrgencyLevel;
  reasons: string[];
  checklist: string[];
};

const HIGH_URGENCY_KEYWORDS = [
  "scam",
  "fraud",
  "lawsuit",
  "legal",
  "refund",
  "cancel",
  "cancelled",
  "terrible",
  "worst",
  "hate",
  "angry",
  "furious",
  "disgusted",
  "never again",
  "warning",
  "avoid",
  "rip off",
  "ripoff",
  "rip-off",
  "threat",
  "sue",
  "chargeback",
];

const MEDIUM_URGENCY_KEYWORDS = [
  "disappointed",
  "issue",
  "problem",
  "broken",
  "damaged",
  "late",
  "delayed",
  "rude",
  "unprofessional",
  "poor",
  "bad",
  "complaint",
  "unhappy",
  "frustrated",
  "confused",
  "wrong",
  "missing",
  "defective",
  "unacceptable",
];

const LOW_URGENCY_KEYWORDS = [
  "question",
  "feedback",
  "suggestion",
  "could",
  "maybe",
  "wondering",
  "curious",
  "how",
  "when",
  "where",
  "info",
];

const RESPONSE_CHECKLIST = [
  "Acknowledge the concern promptly and politely",
  "Apologize for the experience without admitting fault",
  "Ask for specific details to investigate",
  "Offer a clear next step or resolution",
  "Move the conversation to a private channel if needed",
  "Follow up to confirm the issue is resolved",
];

/**
 * Rule-based urgency assessment for a pasted complaint or mention.
 * Returns an urgency level, the matched reasons, and a response checklist.
 * Pure function: no network, no AI, no side effects.
 */
export function assessReputation(text: string): ReputationResult {
  const trimmed = text.trim();
  if (!trimmed) {
    return {
      urgency: "low",
      reasons: ["No text provided."],
      checklist: [],
    };
  }

  const lower = trimmed.toLowerCase();
  const reasons: string[] = [];

  const highMatches = HIGH_URGENCY_KEYWORDS.filter((kw) => lower.includes(kw));
  if (highMatches.length > 0) {
    for (const kw of highMatches) {
      reasons.push(`High-urgency keyword: "${kw}"`);
    }
  }

  const mediumMatches = MEDIUM_URGENCY_KEYWORDS.filter((kw) => lower.includes(kw));
  if (mediumMatches.length > 0) {
    for (const kw of mediumMatches) {
      reasons.push(`Medium-urgency keyword: "${kw}"`);
    }
  }

  const lowMatches = LOW_URGENCY_KEYWORDS.filter((kw) => lower.includes(kw));
  if (lowMatches.length > 0) {
    for (const kw of lowMatches) {
      reasons.push(`Informational keyword: "${kw}"`);
    }
  }

  let urgency: UrgencyLevel;
  if (highMatches.length > 0) urgency = "critical";
  else if (mediumMatches.length > 0) urgency = "medium";
  else if (lowMatches.length > 0) urgency = "low";
  else urgency = "low";

  return {
    urgency,
    reasons,
    checklist: RESPONSE_CHECKLIST,
  };
}
