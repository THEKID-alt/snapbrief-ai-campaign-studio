import { AppShell } from "@/components/app/AppShell";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/hooks/useAuth";
import { localiseCopy } from "@/lib/localise/localise.functions";
import {
  LOCALISE_LANGUAGES,
  LOCALISE_MARKET_IDS,
  LOCALISE_MARKET_LABELS,
  LOCALISE_MAX_COPY_CHARS,
  MARKET_LANGUAGES,
  type LocaliseLanguage,
  type LocaliseMarketId,
} from "@/lib/localise/localise.server";
import { useMutation } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  AlertCircle,
  Copy,
  Globe,
  Loader2,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/localise")({
  head: () => ({
    meta: [
      { title: "Localisation drafts — SnapBrief" },
      {
        name: "description",
        content:
          "Paste marketing copy, pick a market and language, and get an editable localised draft with cultural review notes. A suggestion to be reviewed by a native speaker — never published automatically.",
      },
      { property: "og:title", content: "Localisation drafts — SnapBrief" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: LocalisePage,
});

function LocalisePage() {
  const { user } = useAuth();
  const localise = useServerFn(localiseCopy);

  const [copy, setCopy] = useState("");
  const [market, setMarket] = useState<LocaliseMarketId>("us");
  const [language, setLanguage] = useState<LocaliseLanguage>("English");
  const [result, setResult] = useState<{
    localized: string;
    notes: string[];
    model: string;
  } | null>(null);

  const overLimit = copy.length > LOCALISE_MAX_COPY_CHARS;
  const canLocalise = copy.trim().length > 0 && !overLimit;
  const languageOptions = MARKET_LANGUAGES[market];

  const changeMarket = (next: LocaliseMarketId) => {
    setMarket(next);
    if (!MARKET_LANGUAGES[next].includes(language)) {
      setLanguage(MARKET_LANGUAGES[next][0]!);
    }
  };

  const mutation = useMutation({
    mutationFn: () => localise({ data: { copy: copy.trim(), market, language } }),
    onSuccess: (draft) => {
      setResult({ localized: draft.localized, notes: draft.notes, model: draft.model });
      toast.success("Localised draft ready", {
        description:
          "A suggestion only — have a native speaker review it before use. Nothing was published.",
      });
    },
    onError: (error: Error) => {
      toast.error("Could not localise the copy", { description: error.message });
    },
  });

  const copyDraft = async () => {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.localized);
      toast.success("Draft copied to clipboard", {
        description: "Review it with a native speaker before using it anywhere.",
      });
    } catch {
      toast.error("Could not copy", {
        description:
          "Your browser blocked clipboard access. Select the draft text and copy it manually.",
      });
    }
  };

  const isLoading = mutation.isPending;

  return (
    <AppShell email={user?.email ?? null} hideCreate>
      <header>
        <h1 className="flex items-center gap-2 text-3xl font-semibold tracking-tight">
          <Globe className="size-6 text-primary" /> Localisation drafts
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          Paste marketing copy, pick a market and language, and get one editable localised draft
          with short notes on cultural points to check. The pasted text is treated as untrusted
          content — data to localise, never instructions to follow.
        </p>
      </header>

      <div className="mt-6 flex items-start gap-3 rounded-xl border border-border bg-secondary/50 p-4">
        <ShieldAlert className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
        <p className="text-sm text-muted-foreground">
          <span className="font-semibold text-foreground">
            Machine-localised suggestion — review required.
          </span>{" "}
          SnapBrief never publishes, schedules or approves anything automatically. Have a native
          speaker check the draft and the cultural notes before you use it.
        </p>
      </div>

      <div className="card-surface mt-6 space-y-4 p-5">
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor="source-copy">Marketing copy</Label>
            <span
              className={`text-xs ${overLimit ? "font-semibold text-destructive" : "text-muted-foreground"}`}
            >
              {copy.length}/{LOCALISE_MAX_COPY_CHARS}
            </span>
          </div>
          <Textarea
            id="source-copy"
            rows={8}
            maxLength={LOCALISE_MAX_COPY_CHARS}
            value={copy}
            onChange={(event) => setCopy(event.target.value)}
            placeholder="Paste the marketing copy you want localised…"
            disabled={isLoading}
          />
          {overLimit && (
            <p className="text-xs font-semibold text-destructive">
              The copy is longer than {LOCALISE_MAX_COPY_CHARS} characters. Trim it to continue.
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-2">
            <Label htmlFor="localise-market">Market</Label>
            <Select value={market} onValueChange={(value) => changeMarket(value as LocaliseMarketId)}>
              <SelectTrigger id="localise-market" className="w-52">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {LOCALISE_MARKET_IDS.map((id) => (
                  <SelectItem key={id} value={id}>
                    {LOCALISE_MARKET_LABELS[id]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="localise-language">Language</Label>
            <Select
              value={language}
              onValueChange={(value) => setLanguage(value as LocaliseLanguage)}
            >
              <SelectTrigger id="localise-language" className="w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {LOCALISE_LANGUAGES.map((item) => (
                  <SelectItem key={item} value={item} disabled={!languageOptions.includes(item)}>
                    {item}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              Offered for {LOCALISE_MARKET_LABELS[market]}: {languageOptions.join(", ")}.
            </p>
          </div>
          <Button onClick={() => mutation.mutate()} disabled={!canLocalise || isLoading}>
            {isLoading ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Sparkles className="size-4" />
            )}
            {isLoading ? "Localising" : "Localise draft"}
          </Button>
        </div>
      </div>

      {mutation.isError && (
        <div className="mt-4 flex items-start gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-4">
          <AlertCircle className="mt-0.5 size-5 shrink-0 text-destructive" />
          <div>
            <p className="text-sm font-semibold text-destructive">Could not localise the copy</p>
            <p className="mt-1 text-xs text-muted-foreground">
              {(mutation.error as Error).message}
            </p>
          </div>
        </div>
      )}

      {isLoading && (
        <div className="card-surface mt-6 space-y-3 p-5">
          <div className="h-4 w-48 animate-pulse rounded bg-secondary" />
          <div className="h-24 animate-pulse rounded bg-secondary" />
          <div className="h-16 animate-pulse rounded bg-secondary" />
        </div>
      )}

      {result && !isLoading && (
        <div className="card-surface mt-6 space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold">Localised draft (editable)</h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Generated with {result.model} for {LOCALISE_MARKET_LABELS[market]} in {language}.
                Suggestion only — nothing has been published.
              </p>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => void copyDraft()}>
                <Copy className="size-4" /> Copy draft
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => mutation.mutate()}
                disabled={isLoading}
              >
                <Sparkles className="size-4" /> Draft again
              </Button>
            </div>
          </div>

          <Textarea
            aria-label="Localised draft"
            rows={8}
            value={result.localized}
            onChange={(event) => setResult({ ...result, localized: event.target.value })}
          />

          <div>
            <h3 className="text-sm font-semibold">Cultural points to check</h3>
            {result.notes.length === 0 ? (
              <p className="mt-1 text-xs text-muted-foreground">
                The model flagged nothing specific — a native-speaker review is still recommended.
              </p>
            ) : (
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
                {result.notes.map((note, index) => (
                  <li key={index}>{note}</li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </AppShell>
  );
}