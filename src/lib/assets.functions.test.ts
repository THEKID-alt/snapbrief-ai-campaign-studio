/**
 * Tests for the user-upload validation policy in assets.functions.ts.
 * Pure functions only — no network, no database, no secrets.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  UPLOAD_ALLOWED_MIME_TYPES,
  UPLOAD_MAX_BYTES,
  sanitizeUploadName,
  uploadKindFor,
  validateUploadedAsset,
} from "./assets.functions";

const OWNER = "11111111-2222-3333-4444-555555555555";
const OTHER = "99999999-9999-9999-9999-999999999999";
const MB = 1024 * 1024;

test("allowed upload types are exactly the five documented formats", () => {
  assert.deepEqual([...UPLOAD_ALLOWED_MIME_TYPES].sort(), [
    "image/jpeg",
    "image/png",
    "image/webp",
    "video/mp4",
    "video/webm",
  ]);
  assert.equal(new Set(UPLOAD_ALLOWED_MIME_TYPES).size, UPLOAD_ALLOWED_MIME_TYPES.length);
});

test("size caps are 25 MB for images and 100 MB for videos", () => {
  assert.equal(UPLOAD_MAX_BYTES.image, 25 * MB);
  assert.equal(UPLOAD_MAX_BYTES.video, 100 * MB);
});

test("uploadKindFor maps every allowed type to its kind", () => {
  assert.equal(uploadKindFor("image/png"), "image");
  assert.equal(uploadKindFor("image/jpeg"), "image");
  assert.equal(uploadKindFor("image/webp"), "image");
  assert.equal(uploadKindFor("video/mp4"), "video");
  assert.equal(uploadKindFor("video/webm"), "video");
});

test("uploadKindFor rejects everything else", () => {
  for (const mime of [
    "image/gif",
    "image/avif",
    "image/svg+xml",
    "video/quicktime",
    "video/x-matroska",
    "audio/mpeg",
    "application/pdf",
    "text/plain",
    "",
    "IMAGE/PNG",
  ]) {
    assert.equal(uploadKindFor(mime), null, `${mime} must be rejected`);
  }
});

test("validateUploadedAsset accepts a valid image under the user's own path", () => {
  const result = validateUploadedAsset({
    storagePath: `${OWNER}/uploads/abc123-photo.png`,
    userId: OWNER,
    mimeType: "image/png",
    claimedSizeBytes: 2 * MB,
  });
  assert.equal(result.ok, true);
  if (result.ok) assert.equal(result.kind, "image");
});

test("validateUploadedAsset accepts a valid video under the user's own path", () => {
  const result = validateUploadedAsset({
    storagePath: `${OWNER}/uploads/abc123-clip.mp4`,
    userId: OWNER,
    mimeType: "video/mp4",
    claimedSizeBytes: 50 * MB,
  });
  assert.equal(result.ok, true);
  if (result.ok) assert.equal(result.kind, "video");
});

test("validateUploadedAsset rejects paths not owned by the user", () => {
  for (const storagePath of [
    `${OTHER}/uploads/photo.png`,
    `${OWNER}/../${OTHER}/uploads/photo.png`,
    `${OWNER}/uploads/../secret.png`,
    `uploads/photo.png`,
    `${OWNER}\\uploads\\photo.png`,
    "",
  ]) {
    const result = validateUploadedAsset({
      storagePath,
      userId: OWNER,
      mimeType: "image/png",
      claimedSizeBytes: 1024,
    });
    assert.equal(result.ok, false, `${storagePath} must be rejected`);
    if (!result.ok) assert.match(result.error, /storage path/i);
  }
});

test("validateUploadedAsset rejects disallowed file types with a clear message", () => {
  const result = validateUploadedAsset({
    storagePath: `${OWNER}/uploads/photo.gif`,
    userId: OWNER,
    mimeType: "image/gif",
    claimedSizeBytes: 1024,
  });
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.match(result.error, /Unsupported file type/);
    assert.match(result.error, /PNG, JPEG or WebP/);
  }
});

test("validateUploadedAsset enforces the image size cap", () => {
  const tooBig = validateUploadedAsset({
    storagePath: `${OWNER}/uploads/big.png`,
    userId: OWNER,
    mimeType: "image/png",
    claimedSizeBytes: 25 * MB + 1,
  });
  assert.equal(tooBig.ok, false);
  if (!tooBig.ok) assert.match(tooBig.error, /25 MB/);

  const atLimit = validateUploadedAsset({
    storagePath: `${OWNER}/uploads/exact.png`,
    userId: OWNER,
    mimeType: "image/png",
    claimedSizeBytes: 25 * MB,
  });
  assert.equal(atLimit.ok, true);
});

test("validateUploadedAsset enforces the video size cap", () => {
  const tooBig = validateUploadedAsset({
    storagePath: `${OWNER}/uploads/big.mp4`,
    userId: OWNER,
    mimeType: "video/mp4",
    claimedSizeBytes: 100 * MB + 1,
  });
  assert.equal(tooBig.ok, false);
  if (!tooBig.ok) assert.match(tooBig.error, /100 MB/);

  const atLimit = validateUploadedAsset({
    storagePath: `${OWNER}/uploads/exact.webm`,
    userId: OWNER,
    mimeType: "video/webm",
    claimedSizeBytes: 100 * MB,
  });
  assert.equal(atLimit.ok, true);
});

test("validateUploadedAsset rejects empty, negative and NaN sizes", () => {
  for (const claimedSizeBytes of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
    const result = validateUploadedAsset({
      storagePath: `${OWNER}/uploads/file.png`,
      userId: OWNER,
      mimeType: "image/png",
      claimedSizeBytes,
    });
    assert.equal(result.ok, false, `size ${claimedSizeBytes} must be rejected`);
  }
});

test("sanitizeUploadName strips unsafe characters and caps the length", () => {
  assert.equal(sanitizeUploadName("hero shot.png"), "hero shot.png");
  assert.equal(sanitizeUploadName("../../etc/passwd.png"), ".._.._etc_passwd.png");
  assert.equal(sanitizeUploadName("clip\u0000.mp4"), "clip_.mp4");
  assert.equal(sanitizeUploadName("   "), "Uploaded asset");
  assert.equal(sanitizeUploadName(""), "Uploaded asset");
  assert.equal(sanitizeUploadName("x".repeat(300)).length, 160);
});