import { AppShell } from "@/components/app/AppShell";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { TextField } from "@/components/campaign/fields";
import { useAuth } from "@/hooks/useAuth";
import { MAX_URLS } from "@/lib/research/constants";
import type { ResearchFact } from "@/lib/research/research.server";
import { researchUrls } from "@/lib/research/research.functions";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { AlertCircle, CheckCircle2, Link, Loader2, Search } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/research")({
  head: () => ({
    meta: [
      { title: "Competitor research — SnapBrief" },
      {
        name: "description",
        content:
          "Fetch public competitor pages and extract short, sourced facts. Every fact is labelled researched and backed by a URL the server actually fetched.",
      },
      { property: "og:title", content: "Competitor research — SnapBrief" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ResearchPage,
});

export function validateResearchUrls(urls: string[]): {
  valid: string[];
  fieldErrors: Record<number, string>;
} {
  const valid: string[] = [];
  const fieldErrors: Record<number, string> = {};
  urls.forEach((url, index) => {
    const trimmed = (url ?? "").trim();
    if (!trimmed) return;
    let parsed: URL;
    try {
      parsed = new URL(trimmed);
    } catch {
      fieldErrors[index] = "Enter a valid URL.";
      return;
    }
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      fieldErrors[index] = "Only http/https URLs are allowed.";
      return;
    }
    valid.push(trimmed);
  });
  return { valid, fieldErrors };
}

function ResearchPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const research = useServerFn(researchUrls);
  const [urls, setUrls] = useState<string[]>(["", "", ""]);
  const [fieldErrors, setFieldErrors] = useState<Record<number, string>>({});
  const [result, setResult] = useState<{
    facts: ResearchFact[];
    fetched: Array<{ url: string; status: number; bytes: number }>;
    errors: Array<{ url: string; message: string }>;
  } | null>(null);

  const mutation = useMutation({
    mutationFn: (valid: string[]) => research({ data: valid }),
    onSuccess: (next) => {
      setResult(next);
      setFieldErrors({});
      queryClient.invalidateQueries({ queryKey: ["research"] });
      toast.success("Research complete");
    },
    onError: (error: Error) => {
      toast.error("Research failed", { description: error.message });
    },
  });

  const handleResearch = () => {
    const { valid, fieldErrors: nextErrors } = validateResearchUrls(urls);
    setFieldErrors(nextErrors);
    if (valid.length === 0) {
      toast.error("Enter at least one http/https URL.");
      return;
    }
    mutation.mutate(valid);
  };

  const isLoading = mutation.isPending;
  const hasResult = result !== null;

  return (
    <AppShell email={user?.email ?? null} hideCreate>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-3xl font-semibold tracking-tight">
            <Search className="size-6 text-primary" /> Competitor research
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            Enter up to {MAX_URLS} public page URLs. SnapBrief fetches each page server-side and
            extracts short facts, each labelled "researched" and linked to its source. No Firecrawl
            or paid service is used.
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            type="button"
            onClick={() => {
              setUrls(["", "", ""]);
              setFieldErrors({});
              setResult(null);
            }}
            disabled={isLoading}
          >
            Reset
          </Button>
          <Button onClick={handleResearch} disabled={isLoading}>
            {isLoading ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Search className="size-4" />
            )}
            Research
          </Button>
        </div>
      </header>

      {isLoading && !hasResult ? (
        <div className="mt-8 space-y-3">
          <Skeleton className="h-28 rounded-2xl" />
          <Skeleton className="h-28 rounded-2xl" />
          <Skeleton className="h-28 rounded-2xl" />
        </div>
      ) : (
        <>
          <div className="mt-8 grid gap-4 md:grid-cols-3">
            {urls.map((url, index) => {
              const error = fieldErrors[index];
              return (
                <TextField
                  key={index}
                  id={`research-url-${index}`}
                  label={`URL ${index + 1}`}
                  value={url}
                  onChange={(value) => {
                    const next = [...urls];
                    next[index] = value;
                    setUrls(next);
                    setFieldErrors((prev) => {
                      const updated = { ...prev };
                      delete updated[index];
                      return updated;
                    });
                  }}
                  placeholder="https://example.com"
                  error={error}
                  required={index === 0}
                />
              );
            })}
          </div>

          {hasResult && (
            <section className="mt-8 space-y-5">
              {result.errors.length > 0 && (
                <div className="rounded-xl border border-destructive/20 bg-destructive/5 p-4">
                  <h3 className="text-sm font-semibold text-destructive flex items-center gap-2">
                    <AlertCircle className="size-4" /> Could not fetch some pages
                  </h3>
                  <ul className="mt-2 space-y-1 text-sm text-muted-foreground">
                    {result.errors.map((err) => (
                      <li key={err.url}>{`${err.url}: ${err.message}`}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div>
                <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                  Facts
                </h2>
                {result.facts.length === 0 ? (
                  <p className="mt-2 text-sm text-muted-foreground">
                    No verifiable facts were extracted from the fetched pages.
                  </p>
                ) : (
                  <ul className="mt-2 space-y-3 divide-y divide-border">
                    {result.facts.map((fact, index) => (
                      <li key={index} className="pt-3 first:pt-0">
                        <p className="text-sm leading-relaxed">{fact.fact}</p>
                        <div className="mt-1.5 flex items-center gap-1.5">
                          <span className="inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-semibold">
                            <CheckCircle2 className="size-2.5 mr-1.5" /> researched
                          </span>
                          {fact.sourceUrl.startsWith("http:") ||
                          fact.sourceUrl.startsWith("https:") ? (
                            <a
                              href={fact.sourceUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-sm text-primary hover:underline"
                            >
                              Open source <Link className="size-3.5 ml-1" />
                            </a>
                          ) : null}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground border-t pt-3">
                {result.fetched.map((page) => (
                  <span key={page.url} className="flex items-center gap-1">
                    {page.url}: {page.status} · {Math.round(page.bytes / 1024)} KB
                  </span>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </AppShell>
  );
}
