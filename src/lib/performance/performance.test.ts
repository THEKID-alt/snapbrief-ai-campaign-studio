import { test } from "node:test";
import assert from "node:assert/strict";
import {
  formatCurrency,
  formatNumber,
  formatPercent,
  MAX_FILE_SIZE,
  MAX_ROWS,
  parsePerformanceCsv,
  SAMPLE_CSV,
} from "./performance";

test("parsePerformanceCsv parses valid CSV", () => {
  const csv = `channel,spend,impressions,clicks,conversions
Google Ads,500,10000,250,10
Facebook,300,8000,120,5`;
  const result = parsePerformanceCsv(csv);
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.rows.length, 2);
    assert.equal(result.rows[0]!.channel, "Google Ads");
    assert.equal(result.rows[0]!.spend, 500);
    assert.equal(result.rows[0]!.impressions, 10000);
    assert.equal(result.rows[0]!.clicks, 250);
    assert.equal(result.rows[0]!.conversions, 10);
    assert.equal(result.rows[0]!.ctr, 0.025);
    assert.equal(result.rows[0]!.conversionRate, 0.04);
    assert.equal(result.rows[0]!.costPerConversion, 50);
    assert.equal(result.totals.spend, 800);
    assert.equal(result.totals.impressions, 18000);
    assert.equal(result.totals.clicks, 370);
    assert.equal(result.totals.conversions, 15);
  }
});

test("parsePerformanceCsv handles missing values as null", () => {
  const csv = `channel,spend,impressions,clicks,conversions
Google Ads,,10000,250,`;
  const result = parsePerformanceCsv(csv);
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.rows[0]!.spend, null);
    assert.equal(result.rows[0]!.conversions, null);
    assert.equal(result.rows[0]!.costPerConversion, null);
    assert.equal(result.rows[0]!.ctr, 0.025);
  }
});

test("parsePerformanceCsv returns not available for division by zero", () => {
  const csv = `channel,spend,impressions,clicks,conversions
Google Ads,500,0,0,0`;
  const result = parsePerformanceCsv(csv);
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.rows[0]!.ctr, null);
    assert.equal(result.rows[0]!.conversionRate, null);
    assert.equal(result.rows[0]!.costPerConversion, null);
  }
});

test("parsePerformanceCsv errors on empty file", () => {
  const result = parsePerformanceCsv("");
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.ok(result.error.length > 0);
  }
});

test("parsePerformanceCsv errors on missing column", () => {
  const csv = `channel,spend,impressions,clicks
Google Ads,500,10000,250`;
  const result = parsePerformanceCsv(csv);
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.ok(result.error.includes("conversions"));
  }
});

test("parsePerformanceCsv errors on too many rows", () => {
  const rows = Array.from({ length: MAX_ROWS + 1 }, (_, i) => `Ch${i},1,1,1,1`).join("\n");
  const csv = `channel,spend,impressions,clicks,conversions\n${rows}`;
  const result = parsePerformanceCsv(csv);
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.ok(result.error.includes("Too many rows"));
  }
});

test("parsePerformanceCsv errors on missing channel", () => {
  const csv = `channel,spend,impressions,clicks,conversions
,500,10000,250,10`;
  const result = parsePerformanceCsv(csv);
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.ok(result.error.includes("missing channel"));
  }
});

test("parsePerformanceCsv preserves existing query params style (quoted fields)", () => {
  const csv = `channel,spend,impressions,clicks,conversions
"Google Ads",500,10000,250,10`;
  const result = parsePerformanceCsv(csv);
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.rows[0]!.channel, "Google Ads");
  }
});

test("formatPercent returns not available for null", () => {
  assert.equal(formatPercent(null), "not available");
  assert.equal(formatPercent(0.025), "2.50%");
});

test("formatCurrency returns not available for null", () => {
  assert.equal(formatCurrency(null), "not available");
  assert.equal(formatCurrency(50), "50.00");
});

test("formatNumber returns not available for null", () => {
  assert.equal(formatNumber(null), "not available");
  assert.equal(formatNumber(100), "100");
});

test("SAMPLE_CSV is valid", () => {
  const result = parsePerformanceCsv(SAMPLE_CSV);
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.rows.length, 4);
  }
});

test("MAX_FILE_SIZE and MAX_ROWS are defined", () => {
  assert.ok(MAX_FILE_SIZE > 0);
  assert.ok(MAX_ROWS > 0);
});
