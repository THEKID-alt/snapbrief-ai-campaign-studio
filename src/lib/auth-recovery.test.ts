import { test } from "node:test";
import assert from "node:assert/strict";
import { parseRecoveryError } from "./auth-recovery";

test("returns null when URL has no recovery error parameters", () => {
  assert.equal(parseRecoveryError("http://localhost:3000/auth"), null);
  assert.equal(parseRecoveryError("http://localhost:3000/auth?mode=update"), null);
  assert.equal(
    parseRecoveryError("http://localhost:3000/auth?mode=update#access_token=abc&type=recovery"),
    null,
  );
});

test("returns friendly message for expired or invalid recovery link in hash or query", () => {
  const hashExpired = parseRecoveryError(
    "http://localhost:3000/auth?mode=update#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired",
  );
  assert.equal(
    hashExpired,
    "This password reset link is invalid or has expired. Request a new one below.",
  );

  const queryExpired = parseRecoveryError(
    "http://localhost:3000/auth?mode=update&error=access_denied&error_description=Token+has+expired",
  );
  assert.equal(
    queryExpired,
    "This password reset link is invalid or has expired. Request a new one below.",
  );
});

test("returns generic friendly message for other error codes without leaking raw details", () => {
  const other = parseRecoveryError(
    "http://localhost:3000/auth?mode=update#error=server_error&error_description=internal_stack_trace",
  );
  assert.equal(other, "We couldn't verify this password reset link. Please request a new one below.");
});

test("handles malformed URLs without throwing", () => {
  assert.equal(parseRecoveryError("not-a-url"), null);
});
