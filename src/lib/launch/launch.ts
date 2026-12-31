export type UtmParams = {
  url: string;
  source: string;
  medium: string;
  campaign: string;
  term?: string;
  content?: string;
};

export type UtmResult =
  | { ok: true; url: string }
  | { ok: false; error: string };

/** Validates that a URL is non-empty and uses http or https. */
export function isValidUrl(url: string): boolean {
  if (!url || typeof url !== "string") return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

/**
 * Builds a tracking URL by preserving existing query parameters and appending
 * UTM parameters. Returns an error result if the URL is invalid.
 */
export function buildUtmUrl(params: UtmParams): UtmResult {
  if (!isValidUrl(params.url)) {
    return { ok: false, error: "URL must start with http:// or https://" };
  }

  const url = new URL(params.url);
  if (params.source) url.searchParams.set("utm_source", params.source);
  if (params.medium) url.searchParams.set("utm_medium", params.medium);
  if (params.campaign) url.searchParams.set("utm_campaign", params.campaign);
  if (params.term) url.searchParams.set("utm_term", params.term);
  if (params.content) url.searchParams.set("utm_content", params.content);

  return { ok: true, url: url.toString() };
}

export type ChecklistItem = {
  id: string;
  label: string;
};

export const DEFAULT_CHECKLIST: ChecklistItem[] = [
  { id: "brief", label: "Campaign brief is complete" },
  { id: "assets", label: "All assets generated" },
  { id: "review", label: "Campaign reviewed" },
  { id: "links", label: "Tracking links tested" },
  { id: "budget", label: "Budget confirmed" },
];
