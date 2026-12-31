import { AppShell } from "@/components/app/AppShell";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import {
  formatCurrency,
  formatNumber,
  formatPercent,
  MAX_FILE_SIZE,
  parsePerformanceCsv,
  SAMPLE_CSV,
} from "@/lib/performance/performance";
import { getProfile } from "@/lib/profile.functions";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { BarChart3, Download, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/performance")({
  head: () => ({
    meta: [
      { title: "Performance — SnapBrief" },
      {
        name: "description",
        content: "Parse your own ad results CSV and view CTR, conversion rate and cost per conversion.",
      },
      { property: "og:title", content: "SnapBrief performance" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: PerformancePage,
});

function downloadSampleCsv() {
  const blob = new Blob([SAMPLE_CSV], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "sample-performance.csv";
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function PerformancePage() {
  const { user } = useAuth();
  const fetchProfile = useServerFn(getProfile);
  const profileQuery = useQuery({ queryKey: ["profile"], queryFn: () => fetchProfile({}) });

  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ReturnType<typeof parsePerformanceCsv> | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFile = async (file: File) => {
    setError(null);
    setResult(null);

    if (file.size > MAX_FILE_SIZE) {
      setError(`File is too large. Maximum size is ${Math.round(MAX_FILE_SIZE / 1000)} KB.`);
      return;
    }

    try {
      const text = await file.text();
      const parsed = parsePerformanceCsv(text);
      if (!parsed.ok) {
        setError(parsed.error);
        return;
      }
      setResult(parsed);
    } catch {
      setError("Could not read the file.");
    }
  };

  const onFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) handleFile(file);
    // reset so same file can be re-selected
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  return (
    <AppShell email={user?.email ?? null} name={profileQuery.data?.full_name ?? null}>
      <div className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6">
        <div className="flex items-center gap-3">
          <BarChart3 className="size-6 text-primary" />
          <h1 className="text-2xl font-semibold tracking-tight">Performance</h1>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          Upload your own ad results CSV to see totals and per-channel metrics. Only numbers from your file are used.
          Nothing is uploaded to the server.
        </p>

        <section className="card-surface mt-6 p-5" aria-labelledby="upload-heading">
          <h2 id="upload-heading" className="text-sm font-semibold">
            Upload CSV
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Expected columns: channel, spend, impressions, clicks, conversions. Maximum {MAX_FILE_SIZE / 1000} KB.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              onChange={onFileChange}
              className="hidden"
              id="perf-file-input"
            />
            <Button asChild variant="outline">
              <label htmlFor="perf-file-input" className="cursor-pointer">
                <Upload className="size-4" /> Choose CSV file
              </label>
            </Button>
            <Button variant="ghost" onClick={downloadSampleCsv}>
              <Download className="size-4" /> Download sample CSV
            </Button>
          </div>
          {error && (
            <p className="mt-3 text-sm text-destructive">{error}</p>
          )}
        </section>

        {result && result.ok && (
          <>
            <section className="card-surface mt-6 p-5" aria-labelledby="totals-heading">
              <h2 id="totals-heading" className="text-sm font-semibold">
                Totals
              </h2>
              <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-lg border border-border bg-card p-3">
                  <p className="text-xs text-muted-foreground">Spend</p>
                  <p className="text-lg font-semibold">{formatCurrency(result.totals.spend)}</p>
                </div>
                <div className="rounded-lg border border-border bg-card p-3">
                  <p className="text-xs text-muted-foreground">Impressions</p>
                  <p className="text-lg font-semibold">{formatNumber(result.totals.impressions)}</p>
                </div>
                <div className="rounded-lg border border-border bg-card p-3">
                  <p className="text-xs text-muted-foreground">Clicks</p>
                  <p className="text-lg font-semibold">{formatNumber(result.totals.clicks)}</p>
                </div>
                <div className="rounded-lg border border-border bg-card p-3">
                  <p className="text-xs text-muted-foreground">Conversions</p>
                  <p className="text-lg font-semibold">{formatNumber(result.totals.conversions)}</p>
                </div>
              </div>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-lg border border-border bg-card p-3">
                  <p className="text-xs text-muted-foreground">CTR</p>
                  <p className="text-lg font-semibold">{formatPercent(result.totals.ctr)}</p>
                </div>
                <div className="rounded-lg border border-border bg-card p-3">
                  <p className="text-xs text-muted-foreground">Conversion rate</p>
                  <p className="text-lg font-semibold">{formatPercent(result.totals.conversionRate)}</p>
                </div>
                <div className="rounded-lg border border-border bg-card p-3">
                  <p className="text-xs text-muted-foreground">Cost per conversion</p>
                  <p className="text-lg font-semibold">{formatCurrency(result.totals.costPerConversion)}</p>
                </div>
              </div>
            </section>

            <section className="card-surface mt-6 p-5" aria-labelledby="channels-heading">
              <h2 id="channels-heading" className="text-sm font-semibold">
                Per-channel metrics
              </h2>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border text-left text-xs text-muted-foreground">
                      <th className="py-2 pr-4">Channel</th>
                      <th className="py-2 pr-4">Spend</th>
                      <th className="py-2 pr-4">Impressions</th>
                      <th className="py-2 pr-4">Clicks</th>
                      <th className="py-2 pr-4">Conversions</th>
                      <th className="py-2 pr-4">CTR</th>
                      <th className="py-2 pr-4">Conv. rate</th>
                      <th className="py-2">Cost/conv.</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.rows.map((row, i) => (
                      <tr key={i} className="border-b border-border/50">
                        <td className="py-2 pr-4 font-medium">{row.channel}</td>
                        <td className="py-2 pr-4">{formatCurrency(row.spend)}</td>
                        <td className="py-2 pr-4">{formatNumber(row.impressions)}</td>
                        <td className="py-2 pr-4">{formatNumber(row.clicks)}</td>
                        <td className="py-2 pr-4">{formatNumber(row.conversions)}</td>
                        <td className="py-2 pr-4">{formatPercent(row.ctr)}</td>
                        <td className="py-2 pr-4">{formatPercent(row.conversionRate)}</td>
                        <td className="py-2">{formatCurrency(row.costPerConversion)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
      </div>
    </AppShell>
  );
}
