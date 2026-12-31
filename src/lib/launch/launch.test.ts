import { test } from "node:test";
import assert from "node:assert/strict";
import { buildUtmUrl, DEFAULT_CHECKLIST, isValidUrl } from "./launch";

test("isValidUrl accepts http and https", () => {
  assert.equal(isValidUrl("https://example.com"), true);
  assert.equal(isValidUrl("http://example.com"), true);
});

test("isValidUrl rejects non-http(s) and invalid", () => {
  assert.equal(isValidUrl(""), false);
  assert.equal(isValidUrl("ftp://example.com"), false);
  assert.equal(isValidUrl("javascript:alert(1)"), false);
  assert.equal(isValidUrl("not a url"), false);
  assert.equal(isValidUrl("example.com"), false);
});

test("buildUtmUrl builds a tracking URL with UTM params", () => {
  const result = buildUtmUrl({
    url: "https://example.com/landing",
    source: "newsletter",
    medium: "email",
    campaign: "spring-launch",
    term: "shoes",
    content: "hero-cta",
  });
  assert.equal(result.ok, true);
  if (result.ok) {
    const parsed = new URL(result.url);
    assert.equal(parsed.origin, "https://example.com");
    assert.equal(parsed.pathname, "/landing");
    assert.equal(parsed.searchParams.get("utm_source"), "newsletter");
    assert.equal(parsed.searchParams.get("utm_medium"), "email");
    assert.equal(parsed.searchParams.get("utm_campaign"), "spring-launch");
    assert.equal(parsed.searchParams.get("utm_term"), "shoes");
    assert.equal(parsed.searchParams.get("utm_content"), "hero-cta");
  }
});

test("buildUtmUrl preserves existing query parameters", () => {
  const result = buildUtmUrl({
    url: "https://example.com/page?ref=home&id=42",
    source: "twitter",
    medium: "social",
    campaign: "launch",
  });
  assert.equal(result.ok, true);
  if (result.ok) {
    const parsed = new URL(result.url);
    assert.equal(parsed.searchParams.get("ref"), "home");
    assert.equal(parsed.searchParams.get("id"), "42");
    assert.equal(parsed.searchParams.get("utm_source"), "twitter");
    assert.equal(parsed.searchParams.get("utm_medium"), "social");
    assert.equal(parsed.searchParams.get("utm_campaign"), "launch");
  }
});

test("buildUtmUrl rejects invalid URL", () => {
  const result = buildUtmUrl({
    url: "ftp://example.com",
    source: "x",
    medium: "y",
    campaign: "z",
  });
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.ok(result.error.length > 0);
  }
});

test("buildUtmUrl omits optional term and content when not provided", () => {
  const result = buildUtmUrl({
    url: "https://example.com",
    source: "email",
    medium: "newsletter",
    campaign: "spring",
  });
  assert.equal(result.ok, true);
  if (result.ok) {
    const parsed = new URL(result.url);
    assert.equal(parsed.searchParams.has("utm_term"), false);
    assert.equal(parsed.searchParams.has("utm_content"), false);
  }
});

test("DEFAULT_CHECKLIST has items", () => {
  assert.ok(DEFAULT_CHECKLIST.length > 0);
  assert.ok(DEFAULT_CHECKLIST.every((item) => typeof item.id === "string" && typeof item.label === "string"));
});
