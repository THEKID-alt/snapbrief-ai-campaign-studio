export const MAX_ROWS = 1000;
export const MAX_FILE_SIZE = 1_000_000; // 1 MB

export type PerformanceRow = {
  channel: string;
  spend: number | null;
  impressions: number | null;
  clicks: number | null;
  conversions: number | null;
};

export type ChannelMetrics = {
  channel: string;
  spend: number | null;
  impressions: number | null;
  clicks: number | null;
  conversions: number | null;
  ctr: number | null;
  conversionRate: number | null;
  costPerConversion: number | null;
};

export type PerformanceTotals = {
  spend: number;
  impressions: number;
  clicks: number;
  conversions: number;
  ctr: number | null;
  conversionRate: number | null;
  costPerConversion: number | null;
};

export type PerformanceResult =
  | { ok: true; rows: ChannelMetrics[]; totals: PerformanceTotals }
  | { ok: false; error: string };

function parseNumber(value: string): number | null {
  const trimmed = value.trim();
  if (trimmed === "") return null;
  const num = Number(trimmed);
  if (!Number.isFinite(num)) return null;
  return num;
}

function parseCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (i + 1 < line.length && line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ",") {
        fields.push(current);
        current = "";
      } else {
        current += ch;
      }
    }
  }
  fields.push(current);
  return fields.map((f) => f.trim());
}

function safeDivide(numerator: number | null, denominator: number | null): number | null {
  if (numerator === null || denominator === null) return null;
  if (denominator === 0) return null;
  return numerator / denominator;
}

/**
 * Parses CSV text into performance metrics. Pure function, no side effects.
 * Expected header: channel, spend, impressions, clicks, conversions
 */
export function parsePerformanceCsv(text: string): PerformanceResult {
  if (!text || typeof text !== "string") {
    return { ok: false, error: "File is empty." };
  }

  const lines = text.split(/\r?\n/).filter((line) => line.trim() !== "");
  if (lines.length === 0) {
    return { ok: false, error: "File is empty." };
  }

  if (lines.length > MAX_ROWS + 1) {
    return { ok: false, error: `Too many rows. Maximum ${MAX_ROWS} data rows allowed.` };
  }

  const header = parseCsvLine(lines[0]!).map((h) => h.toLowerCase());
  const requiredColumns = ["channel", "spend", "impressions", "clicks", "conversions"];
  for (const col of requiredColumns) {
    if (!header.includes(col)) {
      return { ok: false, error: `Missing required column: ${col}` };
    }
  }

  const colIndex = (name: string) => header.indexOf(name);

  const rows: ChannelMetrics[] = [];
  let totalSpend = 0;
  let totalImpressions = 0;
  let totalClicks = 0;
  let totalConversions = 0;
  let hasSpend = false;
  let hasImpressions = false;
  let hasClicks = false;
  let hasConversions = false;

  for (let i = 1; i < lines.length; i++) {
    const fields = parseCsvLine(lines[i]!);
    const channel = fields[colIndex("channel")] ?? "";
    if (!channel) {
      return { ok: false, error: `Row ${i + 1}: missing channel name.` };
    }

    const spend = parseNumber(fields[colIndex("spend")] ?? "");
    const impressions = parseNumber(fields[colIndex("impressions")] ?? "");
    const clicks = parseNumber(fields[colIndex("clicks")] ?? "");
    const conversions = parseNumber(fields[colIndex("conversions")] ?? "");

    const ctr = safeDivide(clicks, impressions);
    const conversionRate = safeDivide(conversions, clicks);
    const costPerConversion = safeDivide(spend, conversions);

    rows.push({
      channel,
      spend,
      impressions,
      clicks,
      conversions,
      ctr,
      conversionRate,
      costPerConversion,
    });

    if (spend !== null) { totalSpend += spend; hasSpend = true; }
    if (impressions !== null) { totalImpressions += impressions; hasImpressions = true; }
    if (clicks !== null) { totalClicks += clicks; hasClicks = true; }
    if (conversions !== null) { totalConversions += conversions; hasConversions = true; }
  }

  const totals: PerformanceTotals = {
    spend: hasSpend ? totalSpend : 0,
    impressions: hasImpressions ? totalImpressions : 0,
    clicks: hasClicks ? totalClicks : 0,
    conversions: hasConversions ? totalConversions : 0,
    ctr: safeDivide(hasClicks ? totalClicks : null, hasImpressions ? totalImpressions : null),
    conversionRate: safeDivide(hasConversions ? totalConversions : null, hasClicks ? totalClicks : null),
    costPerConversion: safeDivide(hasSpend ? totalSpend : null, hasConversions ? totalConversions : null),
  };

  return { ok: true, rows, totals };
}

export function formatPercent(value: number | null): string {
  if (value === null) return "not available";
  return `${(value * 100).toFixed(2)}%`;
}

export function formatCurrency(value: number | null): string {
  if (value === null) return "not available";
  return value.toFixed(2);
}

export function formatNumber(value: number | null): string {
  if (value === null) return "not available";
  return String(value);
}

export const SAMPLE_CSV = `channel,spend,impressions,clicks,conversions
Google Ads,500,10000,250,10
Facebook,300,8000,120,5
Instagram,200,5000,80,3
Email,50,2000,40,2
`;
