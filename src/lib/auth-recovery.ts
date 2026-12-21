/**
 * Pure helpers for parsing password-recovery redirect URLs from Supabase Auth.
 */

export function parseRecoveryError(href: string): string | null {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return null;
  }

  const hashParams = new URLSearchParams(url.hash.replace(/^#/, ""));
  const error = url.searchParams.get("error") ?? hashParams.get("error");
  const errorCode = url.searchParams.get("error_code") ?? hashParams.get("error_code");
  const errorDescription =
    url.searchParams.get("error_description") ?? hashParams.get("error_description") ?? "";

  if (!error && !errorCode) return null;

  const lowerDesc = errorDescription.toLowerCase();
  if (errorCode === "otp_expired" || lowerDesc.includes("expired") || lowerDesc.includes("invalid")) {
    return "This password reset link is invalid or has expired. Request a new one below.";
  }

  return "We couldn't verify this password reset link. Please request a new one below.";
}
