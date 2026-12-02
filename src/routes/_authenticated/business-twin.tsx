import { AppShell } from "@/components/app/AppShell";
import {
  AudienceProfileEditor,
  BusinessProfileEditor,
  PositioningEditor,
} from "@/components/business-twin/TwinCoreEditors";
import {
  CompetitorsEditor,
  EvidenceSourcesEditor,
  MarketInsightsEditor,
} from "@/components/business-twin/TwinListsEditors";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/hooks/useAuth";
import {
  emptyBusinessTwin,
  sanitizeBusinessTwin,
  summarizeBusinessTwinEvidence,
  type BusinessTwin,
} from "@/lib/business-twin-schema";
import { getBusinessTwin, saveBusinessTwin } from "@/lib/business-twin.functions";
import { getProfile } from "@/lib/profile.functions";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useBlocker } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Building2, CheckCircle2, Info, Loader2, RefreshCw, RotateCcw, Save } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/business-twin")({
  head: () => ({
    meta: [
      { title: "Business Twin — SnapBrief" },
      {
        name: "description",
        content:
          "Store persistent business intelligence, customer personas, positioning, competitors, market insights, and verified evidence sources for SnapBrief campaigns.",
      },
      { property: "og:title", content: "SnapBrief Business Twin" },
      {
        property: "og:description",
        content:
          "Persistent workspace business intelligence with clear separation of verified evidence and unverified hypotheses.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: BusinessTwinPage,
});

function BusinessTwinPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const fetchTwin = useServerFn(getBusinessTwin);
  const saveTwin = useServerFn(saveBusinessTwin);
  const fetchProfile = useServerFn(getProfile);

  const twinQuery = useQuery({ queryKey: ["business-twin"], queryFn: () => fetchTwin({}) });
  const profileQuery = useQuery({ queryKey: ["profile"], queryFn: () => fetchProfile({}) });

  const serverTwin = useMemo<BusinessTwin>(
    () => twinQuery.data?.twin ?? emptyBusinessTwin(),
    [twinQuery.data],
  );
  const persisted = twinQuery.data?.persisted ?? false;

  // Keep unsaved edits isolated so background query refetches never clobber user drafts.
  const [draft, setDraft] = useState<BusinessTwin | null>(null);
  const allowLeaveRef = useRef(false);
  const form = draft ?? serverTwin;
  const hasEdits = draft !== null && JSON.stringify(draft) !== JSON.stringify(serverTwin);
  const canSave = hasEdits || (!persisted && Boolean(twinQuery.data));

  const blocker = useBlocker({
    shouldBlockFn: () => !allowLeaveRef.current && hasEdits,
    enableBeforeUnload: () => !allowLeaveRef.current && hasEdits,
    withResolver: true,
  });

  const summary = useMemo(() => summarizeBusinessTwinEvidence(form), [form]);

  const citationCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const comp of form.competitors) {
      for (const id of comp.sourceIds) counts[id] = (counts[id] ?? 0) + 1;
    }
    for (const ins of form.marketInsights) {
      for (const id of ins.sourceIds) counts[id] = (counts[id] ?? 0) + 1;
    }
    return counts;
  }, [form.competitors, form.marketInsights]);

  const updateForm = (updater: (current: BusinessTwin) => BusinessTwin) => {
    setDraft((prev) => updater(prev ?? serverTwin));
  };

  const saveMutation = useMutation({
    mutationFn: async (payload: BusinessTwin) => {
      const validated = sanitizeBusinessTwin(payload);
      return saveTwin({ data: { twin: validated } });
    },
    onSuccess: async (saved) => {
      queryClient.setQueryData(["business-twin"], saved);
      setDraft(null);
      toast.success("Business Twin saved");
    },
    onError: (error: Error) => {
      toast.error("Could not save Business Twin", { description: error.message });
    },
  });

  const handleSaveAndLeave = async () => {
    try {
      await saveMutation.mutateAsync(form);
      allowLeaveRef.current = true;
      blocker.proceed?.();
    } catch {
      // Error toast already shown by mutation.
    }
  };

  return (
    <AppShell email={user?.email ?? null} name={profileQuery.data?.full_name ?? null} hideCreate>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-3xl font-semibold tracking-tight">
            <Building2 className="size-6 text-primary" /> Business Twin
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            Your persistent workspace intelligence. Future campaigns read this record and keep
            verified/researched facts separate from unverified hypotheses and AI assumptions.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            onClick={() => setDraft(null)}
            disabled={!hasEdits || saveMutation.isPending}
          >
            <RotateCcw className="size-4" /> Reset
          </Button>
          <Button
            onClick={() => saveMutation.mutate(form)}
            disabled={!canSave || saveMutation.isPending}
          >
            {saveMutation.isPending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Save className="size-4" />
            )}
            {persisted ? "Save Business Twin" : "Save initial Twin"}
          </Button>
        </div>
      </header>

      {twinQuery.isLoading ? (
        <div className="mt-8 space-y-4">
          <Skeleton className="h-24 rounded-2xl" />
          <Skeleton className="h-96 rounded-2xl" />
        </div>
      ) : twinQuery.isError ? (
        <div className="card-surface mt-8 flex flex-wrap items-center justify-between gap-4 p-6">
          <p className="text-sm text-destructive">
            {(twinQuery.error as Error).message || "Could not load your Business Twin."}
          </p>
          <Button variant="outline" size="sm" onClick={() => twinQuery.refetch()}>
            <RefreshCw className="size-4" /> Try again
          </Button>
        </div>
      ) : (
        <>
          <section
            aria-label="Business Twin evidence summary"
            className="card-surface mt-6 grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-4"
          >
            <div>
              <p className="text-xs text-muted-foreground">Sections populated</p>
              <p className="mt-1 text-xl font-semibold">
                {summary.sectionsCompleted} / {summary.totalSections}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Verified / Researched</p>
              <p className="mt-1 flex items-center gap-1.5 text-xl font-semibold text-primary">
                <CheckCircle2 className="size-4" />
                {summary.groundedTotal}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Hypotheses / AI Assumptions</p>
              <p className="mt-1 text-xl font-semibold">{summary.unverifiedTotal}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Evidence sources</p>
              <p className="mt-1 text-xl font-semibold">{summary.evidenceSourcesCount}</p>
            </div>
          </section>

          {!persisted && (
            <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-border bg-secondary/50 px-4 py-3 text-xs text-muted-foreground">
              <Info className="mt-0.5 size-4 shrink-0 text-primary" />
              <span>
                Draft prefilled from your existing Profile and Brand Kit. Review the evidence status
                tags and click <strong>Save initial Twin</strong> to persist it for future
                campaigns.
              </span>
            </div>
          )}

          {hasEdits && (
            <p className="mt-4 text-xs font-medium text-primary">
              You have unsaved Business Twin edits.
            </p>
          )}

          <Tabs defaultValue="business" className="mt-6">
            <TabsList className="flex h-auto w-full flex-wrap justify-start gap-1">
              <TabsTrigger value="business">Business &amp; Offer</TabsTrigger>
              <TabsTrigger value="audience">Audience</TabsTrigger>
              <TabsTrigger value="positioning">Positioning</TabsTrigger>
              <TabsTrigger value="competitors">
                Competitors ({form.competitors.length})
              </TabsTrigger>
              <TabsTrigger value="insights">
                Market Insights ({form.marketInsights.length})
              </TabsTrigger>
              <TabsTrigger value="evidence">
                Evidence &amp; Sources ({form.evidenceSources.length})
              </TabsTrigger>
            </TabsList>

            <TabsContent value="business" className="mt-4">
              <BusinessProfileEditor
                value={form.businessProfile}
                onChange={(businessProfile) =>
                  updateForm((cur) => ({ ...cur, businessProfile }))
                }
              />
            </TabsContent>

            <TabsContent value="audience" className="mt-4">
              <AudienceProfileEditor
                value={form.audienceProfile}
                onChange={(audienceProfile) =>
                  updateForm((cur) => ({ ...cur, audienceProfile }))
                }
              />
            </TabsContent>

            <TabsContent value="positioning" className="mt-4">
              <PositioningEditor
                value={form.positioning}
                onChange={(positioning) => updateForm((cur) => ({ ...cur, positioning }))}
              />
            </TabsContent>

            <TabsContent value="competitors" className="mt-4">
              <CompetitorsEditor
                items={form.competitors}
                sources={form.evidenceSources}
                onChange={(competitors) => updateForm((cur) => ({ ...cur, competitors }))}
              />
            </TabsContent>

            <TabsContent value="insights" className="mt-4">
              <MarketInsightsEditor
                items={form.marketInsights}
                sources={form.evidenceSources}
                onChange={(marketInsights) => updateForm((cur) => ({ ...cur, marketInsights }))}
              />
            </TabsContent>

            <TabsContent value="evidence" className="mt-4">
              <EvidenceSourcesEditor
                items={form.evidenceSources}
                citationCounts={citationCounts}
                onChange={(evidenceSources) =>
                  updateForm((cur) => sanitizeBusinessTwin({ ...cur, evidenceSources }))
                }
              />
            </TabsContent>
          </Tabs>
        </>
      )}

      <AlertDialog open={blocker.status === "blocked"}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Unsaved Business Twin edits</AlertDialogTitle>
            <AlertDialogDescription>
              You have unsaved changes in your Business Twin. Save them before leaving or discard
              them.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => blocker.reset?.()}>
              Stay &amp; keep editing
            </AlertDialogCancel>
            <Button variant="outline" onClick={() => blocker.proceed?.()}>
              Discard &amp; leave
            </Button>
            <AlertDialogAction onClick={handleSaveAndLeave} disabled={saveMutation.isPending}>
              Save &amp; leave
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AppShell>
  );
}