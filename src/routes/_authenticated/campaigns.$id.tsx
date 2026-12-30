import { AppShell } from "@/components/app/AppShell";
import { DemoNotice } from "@/components/DemoNotice";
import { AskSnapBrief } from "@/components/campaign/AskSnapBrief";
import { CampaignReview } from "@/components/campaign/CampaignReview";
import { CreativeBibleEditor } from "@/components/campaign/CreativeBibleEditor";
import { NextSteps } from "@/components/campaign/NextSteps";
import { SectionEditor } from "@/components/workspace/SectionEditor";
import { SectionImprove } from "@/components/workspace/SectionImprove";
import { CampaignChecksPanel } from "@/components/optimisation/CampaignChecksPanel";
import { BudgetPlannerPanel } from "@/components/optimisation/BudgetPlannerPanel";
import { CampaignNav } from "@/components/campaign/CampaignNav";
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
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/hooks/useAuth";
import {
  SECTION_LABELS,
  SECTION_TYPES,
  type CampaignRecord,
  type CampaignSection,
  type SectionType,
  type VideoContent,
} from "@/lib/campaign-schema";
import {
  generateCampaignContent,
  generateMissingCampaignSections,
  getCampaign,
  regenerateCampaignAsset,
  regenerateCampaignSection,
  updateCampaignSection,
} from "@/lib/campaigns.functions";
import { countSectionAssets, getMissingSections } from "@/lib/channels/registry";
import { getProviderStatus } from "@/lib/director.functions";
import { clearSubmittedDraft } from "@/lib/draft-save";
import {
  buildCalendar,
  calendarToCsv,
  calendarToMarkdown,
  downloadCalendar,
  formatDate,
  type SectionInput,
} from "@/lib/calendar/calendar";
import {
  campaignToMarkdown,
  copyToClipboard,
  downloadTextFile,
  sectionToMarkdown,
  slugify,
} from "@/lib/export";
import { getProfile } from "@/lib/profile.functions";
import { promptPackMarkdown, shotListMarkdown } from "@/lib/storyboard/storyboard";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useBlocker } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  AlertTriangle,
  ArrowLeft,
  Compass,
  Copy,
  Download,
  Loader2,
  PlusCircle,
  RefreshCw,
  Save,
  Sparkles,
  Wand2,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/campaigns/$id")({
  head: () => ({
    meta: [
      { title: "Campaign workspace — SnapBrief" },
      {
        name: "description",
        content: "Edit, regenerate and export every part of your SnapBrief marketing campaign.",
      },
      { property: "og:title", content: "SnapBrief campaign workspace" },
      { property: "og:description", content: "Edit and export your generated marketing campaign." },
      { name: "robots", content: "noindex" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: CampaignWorkspace,
});

function CampaignWorkspace() {
  const { id } = Route.useParams();
  return <CampaignWorkspaceContent key={id} id={id} />;
}

function CampaignWorkspaceContent({ id }: { id: string }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const fetchCampaign = useServerFn(getCampaign);
  const fetchProfile = useServerFn(getProfile);
  const fetchProviders = useServerFn(getProviderStatus);
  const saveSection = useServerFn(updateCampaignSection);
  const regenerate = useServerFn(regenerateCampaignSection);
  const regenerateAssetFn = useServerFn(regenerateCampaignAsset);
  const generateAll = useServerFn(generateCampaignContent);
  const generateMissing = useServerFn(generateMissingCampaignSections);

  const campaignQuery = useQuery({
    queryKey: ["campaign", id],
    queryFn: () => fetchCampaign({ data: { id } }),
  });
  const profileQuery = useQuery({ queryKey: ["profile"], queryFn: () => fetchProfile({}) });
  const providerQuery = useQuery({ queryKey: ["providers"], queryFn: () => fetchProviders({}) });
  const aiConfigured = providerQuery.data?.some((p) => p.id === "gemini" && p.configured) ?? true;

  const [active, setActive] = useState<SectionType>("strategy");
  const [drafts, setDrafts] = useState<Partial<Record<SectionType, unknown>>>({});
  const [creativeBibleDirty, setCreativeBibleDirty] = useState(false);
  const [sectionImproving, setSectionImproving] = useState(false);
  const [regeneratingIndex, setRegeneratingIndex] = useState<number | null>(null);
  const [calendarStartDate, setCalendarStartDate] = useState<Date>(new Date());
  const [generationError, setGenerationError] = useState<{
    action: string;
    message: string;
    retry: () => void;
  } | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    onConfirm: () => void;
  } | null>(null);

  const detail = campaignQuery.data;
  const sections = detail?.sections ?? [];
  const sectionByType = new Map(
    sections.map((section) => [section.section_type as SectionType, section]),
  );
  const activeSection = sectionByType.get(active);
  const activeContent = drafts[active] ?? activeSection?.content;
  const isDirty = drafts[active] !== undefined;
  const dirtySections = SECTION_TYPES.filter((type) => drafts[type] !== undefined);
  const hasAnyUnsaved = dirtySections.length > 0 || creativeBibleDirty;
  const calendarKinds: SectionType[] = ["social", "email", "ads", "video"];
  const hasCalendarContent = calendarKinds.some((type) => {
    const c = drafts[type] ?? sectionByType.get(type)?.content;
    return c !== undefined && c !== null;
  });
  const missingSections = getMissingSections(sections.map((s) => s.section_type));

  const navigationBlocker = useBlocker({
    shouldBlockFn: () => hasAnyUnsaved,
    enableBeforeUnload: () => hasAnyUnsaved,
    withResolver: true,
  });

  const saveMutation = useMutation({
    mutationFn: (args: { sectionType: SectionType; content: unknown }) =>
      saveSection({ data: { campaignId: id, ...args } }),
    onSuccess: async (_result, args) => {
      setDrafts((prev) => ({ ...prev, [args.sectionType]: clearSubmittedDraft(prev[args.sectionType], args.content) }));
      await queryClient.invalidateQueries({ queryKey: ["campaign", id] });
      await queryClient.invalidateQueries({ queryKey: ["campaigns"] });
      toast.success(`${SECTION_LABELS[args.sectionType]} saved`);
    },
    onError: (error: Error) => toast.error("Could not save", { description: error.message }),
  });

  const saveAllMutation = useMutation({
    mutationFn: async () => {
      for (const sectionType of dirtySections) {
        const content = drafts[sectionType];
        if (content !== undefined) {
          await saveSection({ data: { campaignId: id, sectionType, content } });
          setDrafts((prev) => ({ ...prev, [sectionType]: clearSubmittedDraft(prev[sectionType], content) }));
        }
      }
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["campaign", id] });
      await queryClient.invalidateQueries({ queryKey: ["campaigns"] });
      toast.success("All campaign edits saved");
    },
    onError: async (error: Error) => {
      await queryClient.invalidateQueries({ queryKey: ["campaign", id] });
      await queryClient.invalidateQueries({ queryKey: ["campaigns"] });
      toast.error("Could not save all edits", { description: error.message });
    },
  });

  const regenerateMutation = useMutation({
    mutationFn: (sectionType: SectionType) => regenerate({ data: { id, sectionType } }),
    onMutate: () => setGenerationError(null),
    onSuccess: async (result, sectionType) => {
      setDrafts((prev) => ({ ...prev, [sectionType]: undefined }));
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["campaign", id] }),
        queryClient.invalidateQueries({ queryKey: ["campaigns"] }),
        queryClient.invalidateQueries({ queryKey: ["section-versions", id, sectionType] }),
      ]);
      toast.success(`${SECTION_LABELS[sectionType]} regenerated`, {
        description: result.isDemo
          ? "Demo content — connect AI to generate live copy."
          : "Previous version saved to history.",
      });
    },
    onError: (error: Error, sectionType) => {
      setGenerationError({
        action: `Regenerating ${SECTION_LABELS[sectionType]}`,
        message: error.message,
        retry: () => regenerateMutation.mutate(sectionType),
      });
      toast.error("Regeneration failed", { description: error.message });
    },
  });

  const regenerateAssetMutation = useMutation({
    mutationFn: (args: { sectionType: "ads" | "social"; index: number }) =>
      regenerateAssetFn({ data: { id, ...args } }),
    onMutate: (args) => {
      setGenerationError(null);
      setRegeneratingIndex(args.index);
    },
    onSettled: () => setRegeneratingIndex(null),
    onSuccess: async (result, args) => {
      setDrafts((prev) => ({ ...prev, [args.sectionType]: undefined }));
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["campaign", id] }),
        queryClient.invalidateQueries({ queryKey: ["campaigns"] }),
        queryClient.invalidateQueries({ queryKey: ["section-versions", id, args.sectionType] }),
      ]);
      toast.success(
        args.sectionType === "ads"
          ? `Ad variation ${args.index + 1} regenerated`
          : `Social post regenerated`,
        {
          description: result.isDemo
            ? "Demo content — connect AI to generate live copy."
            : "Previous version saved to history.",
        },
      );
    },
    onError: (error: Error, args) => {
      setGenerationError({
        action:
          args.sectionType === "ads"
            ? `Regenerating Ad variation ${args.index + 1}`
            : `Regenerating Social post ${args.index + 1}`,
        message: error.message,
        retry: () => regenerateAssetMutation.mutate(args),
      });
      toast.error("Asset regeneration failed", { description: error.message });
    },
  });

  const generateAllMutation = useMutation({
    mutationFn: () => generateAll({ data: { id } }),
    onMutate: () => setGenerationError(null),
    onSuccess: async (result) => {
      setDrafts({});
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["campaign", id] }),
        queryClient.invalidateQueries({ queryKey: ["campaigns"] }),
        queryClient.invalidateQueries({ queryKey: ["profile"] }),
        queryClient.invalidateQueries({ queryKey: ["section-versions", id] }),
        queryClient.invalidateQueries({ queryKey: ["next-steps", id] }),
      ]);
      toast.success("Campaign generated", {
        description: result.isDemo ? "Demo content — connect AI to generate live copy." : undefined,
      });
    },
    onError: (error: Error) => {
      setGenerationError({
        action: "Generating full campaign",
        message: error.message,
        retry: () => generateAllMutation.mutate(),
      });
      toast.error("Generation failed", { description: error.message });
    },
  });

  const generateMissingMutation = useMutation({
    mutationFn: () => generateMissing({ data: { id } }),
    onMutate: () => setGenerationError(null),
    onSuccess: async (result) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["campaign", id] }),
        queryClient.invalidateQueries({ queryKey: ["campaigns"] }),
        queryClient.invalidateQueries({ queryKey: ["profile"] }),
        queryClient.invalidateQueries({ queryKey: ["next-steps", id] }),
      ]);
      if (result.generated.length === 0) {
        toast.success("All campaign channels are already generated.");
        return;
      }
      toast.success(
        `Generated ${result.generated.length} missing channel${result.generated.length === 1 ? "" : "s"}`,
        {
          description: result.isDemo
            ? "Demo content — existing channels and edits were kept untouched."
            : "Existing channels and unsaved edits were kept untouched.",
        },
      );
    },
    onError: (error: Error) => {
      setGenerationError({
        action: "Generating missing assets",
        message: error.message,
        retry: () => generateMissingMutation.mutate(),
      });
      toast.error("Could not generate missing assets", { description: error.message });
    },
  });

  const anyBusy =
    sectionImproving ||
    generateAllMutation.isPending ||
    generateMissingMutation.isPending ||
    saveMutation.isPending ||
    saveAllMutation.isPending ||
    regenerateMutation.isPending ||
    regenerateAssetMutation.isPending;

  const handleGenerateAll = () => {
    if (dirtySections.length > 0) {
      setPendingConfirm({
        title: "Discard unsaved edits and regenerate all?",
        description: `Regenerating all channels will replace your unsaved edits in ${dirtySections
          .map((s) => SECTION_LABELS[s])
          .join(", ")}.`,
        confirmLabel: "Discard & regenerate all",
        onConfirm: () => generateAllMutation.mutate(),
      });
      return;
    }
    generateAllMutation.mutate();
  };

  if (campaignQuery.isLoading) {
    return (
      <AppShell email={user?.email ?? null} name={profileQuery.data?.full_name ?? null}>
        <div className="mx-auto w-full max-w-5xl space-y-4 px-4 py-10 sm:px-6">
          <Skeleton className="h-10 w-72 rounded-lg" />
          <Skeleton className="h-12 rounded-lg" />
          <Skeleton className="h-96 rounded-2xl" />
        </div>
      </AppShell>
    );
  }

  if (campaignQuery.isError || !detail) {
    return (
      <AppShell email={user?.email ?? null} name={profileQuery.data?.full_name ?? null}>
        <div className="mx-auto w-full max-w-xl px-4 py-20 text-center sm:px-6">
          <h1 className="text-xl font-semibold">Campaign unavailable</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {(campaignQuery.error as Error | undefined)?.message ??
              "We couldn't load this campaign."}
          </p>
          <div className="mt-6 flex justify-center gap-2">
            <Button variant="outline" onClick={() => campaignQuery.refetch()}>
              Try again
            </Button>
            <Button asChild variant="ghost">
              <Link to="/dashboard">Back to dashboard</Link>
            </Button>
          </div>
        </div>
      </AppShell>
    );
  }

  const campaign = detail.campaign as unknown as CampaignRecord;
  const isDemo = sections.some((section) => section.is_demo);

  const exportAll = () => {
    downloadTextFile(
      `${slugify(campaign.name)}-campaign.md`,
      campaignToMarkdown(
        campaign,
        sections.map((s) => ({
          section_type: s.section_type as SectionType,
          content: drafts[s.section_type as SectionType] ?? s.content,
          is_demo: s.is_demo,
        })),
      ),
    );
    toast.success("Campaign exported");
  };

  const downloadCampaignCalendar = () => {
    if (!calendarStartDate) return;
    const calendarSections = SECTION_TYPES.map((type) => ({
      section_type: type,
      content: drafts[type] ?? sectionByType.get(type)?.content,
    }));
    const entries = buildCalendar(calendarSections as unknown as SectionInput[], calendarStartDate);
    if (entries.length === 0) {
      toast.error("No content to schedule");
      return;
    }
    const base = `${slugify(campaign.name)}-calendar`;
    downloadCalendar(base, calendarToMarkdown(entries, campaign.name), calendarToCsv(entries));
    toast.success("Calendar downloaded");
  };

  const copySection = async () => {
    const ok = await copyToClipboard(sectionToMarkdown(active, activeContent));
    if (ok) toast.success(`${SECTION_LABELS[active]} copied`);
    else toast.error("Copy failed — your browser blocked clipboard access");
  };

  return (
    <AppShell email={user?.email ?? null} name={profileQuery.data?.full_name ?? null}>
      <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6">
        <Button asChild variant="ghost" size="sm" className="-ml-2">
          <Link to="/dashboard">
            <ArrowLeft className="size-4" /> All campaigns
          </Link>
        </Button>
        <CampaignNav id={id} current="workspace" />

        <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight">{campaign.name}</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {campaign.product?.brandName ? `${campaign.product.brandName} · ` : ""}
              {campaign.product?.name} · {campaign.objective?.primary} · {campaign.style?.preset}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {hasAnyUnsaved
                ? [
                    dirtySections.length > 0
                      ? `Unsaved edits in ${dirtySections.length} channel${dirtySections.length === 1 ? "" : "s"}`
                      : "",
                    creativeBibleDirty ? "Unsaved Creative Bible edits" : "",
                  ]
                    .filter(Boolean)
                    .join(" · ")
                : `Saved · updated ${new Date(campaign.updated_at).toLocaleString()}`}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {dirtySections.length > 0 && (
              <Button
                variant="secondary"
                onClick={() => saveAllMutation.mutate()}
                disabled={anyBusy}
              >
                {saveAllMutation.isPending ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Save className="size-4" />
                )}
                {dirtySections.length === 1
                  ? "Save edits (1)"
                  : `Save all edits (${dirtySections.length})`}
              </Button>
            )}
            <Button asChild variant="outline">
              <Link to="/onboarding/$id" params={{ id }}>
                <Compass className="size-4" /> Smart onboarding
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="/studio/$id" params={{ id }}>
                <Wand2 className="size-4" /> Creative Studio
              </Link>
            </Button>
            <Button variant="outline" onClick={exportAll} disabled={sections.length === 0}>
              <Download className="size-4" /> Export campaign
            </Button>
            {sections.length > 0 && missingSections.length > 0 && (
              <Button
                variant="secondary"
                onClick={() => generateMissingMutation.mutate()}
                disabled={anyBusy}
              >
                {generateMissingMutation.isPending ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <PlusCircle className="size-4" />
                )}
                Generate missing assets ({missingSections.length})
              </Button>
            )}
            <Button onClick={handleGenerateAll} disabled={anyBusy}>
              {generateAllMutation.isPending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Sparkles className="size-4" />
              )}
              {sections.length === 0 ? "Generate" : "Regenerate all"}
            </Button>
          </div>
        </div>

        {isDemo && <DemoNotice className="mt-6" />}

        {generationError && !anyBusy && (
          <div
            role="alert"
            className="mt-6 flex flex-wrap items-start justify-between gap-3 rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-sm"
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-destructive" />
              <div className="space-y-1">
                <p className="font-semibold text-foreground">{generationError.action} failed</p>
                <p className="text-muted-foreground">{generationError.message}</p>
                <p className="text-xs text-muted-foreground">
                  Your brief, saved sections, and unsaved edits are still intact.{" "}
                  {!aiConfigured ? (
                    <>
                      No live AI key is configured — check{" "}
                      <Link to="/providers" className="underline">
                        AI providers
                      </Link>
                      .
                    </>
                  ) : (
                    <>
                      If this persists, verify your key in{" "}
                      <Link to="/providers" className="underline">
                        AI providers
                      </Link>
                      .
                    </>
                  )}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={generationError.retry}
                disabled={anyBusy}
              >
                <RefreshCw className="size-4" /> Try again
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setGenerationError(null)}>
                Dismiss
              </Button>
            </div>
          </div>
        )}

        {(campaign.status === "error" || campaign.status === "generating") &&
          !generateAllMutation.isPending && (
            <div
              role="alert"
              className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-sm"
            >
              <div className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 size-4 shrink-0 text-destructive" />
                <p>
                  <span className="font-semibold">
                    {campaign.status === "generating"
                      ? "A previous generation was interrupted."
                      : "Last generation did not finish."}
                  </span>{" "}
                  Your brief and any saved sections are intact.
                  {!aiConfigured && (
                    <>
                      {" "}
                      Check{" "}
                      <Link to="/providers" className="underline">
                        AI providers
                      </Link>{" "}
                      for live setup.
                    </>
                  )}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {sections.length > 0 && missingSections.length > 0 && (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => generateMissingMutation.mutate()}
                    disabled={anyBusy}
                  >
                    <PlusCircle className="size-4" /> Generate missing ({missingSections.length})
                  </Button>
                )}
                <Button size="sm" variant="outline" onClick={handleGenerateAll} disabled={anyBusy}>
                  <RefreshCw className="size-4" /> Retry generation
                </Button>
              </div>
            </div>
          )}

        {(generateAllMutation.isPending || generateMissingMutation.isPending) && (
          <div
            role="status"
            className="mt-6 flex items-center gap-3 rounded-xl border border-primary/30 bg-primary/5 p-4 text-sm"
          >
            <Loader2 className="size-4 shrink-0 animate-spin text-primary" />
            <p>
              {generateMissingMutation.isPending
                ? `Generating missing channels (${missingSections.map((s) => SECTION_LABELS[s]).join(", ")}) without overwriting your existing edits…`
                : "Generating strategy, paid ads, social posts, email, video storyboard, and landing page copy…"}
            </p>
          </div>
        )}

        {sections.length === 0 ? (
          <div className="card-surface mt-8 p-10 text-center">
            <h2 className="text-lg font-semibold">
              {generateAllMutation.isPending ? "Generating your campaign…" : "Ready to generate"}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Run a generation to create strategy, ads, social posts, email, video script and
              landing copy.
            </p>
            {!aiConfigured && (
              <p className="mx-auto mt-3 max-w-md text-xs text-muted-foreground">
                No AI provider key is configured, so generating now will create clearly labelled
                demo data. Configure a key in{" "}
                <Link to="/providers" className="underline">
                  AI providers
                </Link>{" "}
                for live copy.
              </p>
            )}
            <Button
              className="mt-5"
              onClick={() => generateAllMutation.mutate()}
              disabled={anyBusy}
            >
              {generateAllMutation.isPending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Sparkles className="size-4" />
              )}
              {generateAllMutation.isPending ? "Generating…" : "Generate campaign"}
            </Button>
          </div>
        ) : (
          <>
            <Tabs
              id="campaign-sections"
              value={active}
              onValueChange={(value) => setActive(value as SectionType)}
              className="mt-8"
            >
              <TabsList className="flex h-auto w-full flex-wrap justify-start gap-1">
                {SECTION_TYPES.map((type) => {
                  const content = drafts[type] ?? sectionByType.get(type)?.content;
                  const assetCount = countSectionAssets(type, content);
                  const tabDirty = drafts[type] !== undefined;
                  const isMissing = !sectionByType.has(type);
                  return (
                    <TabsTrigger key={type} value={type} disabled={anyBusy}>
                      {SECTION_LABELS[type]}
                      {assetCount !== null && (
                        <span className="ml-1.5 text-xs text-muted-foreground">({assetCount})</span>
                      )}
                      {isMissing && (
                        <span className="ml-1.5 text-[11px] text-muted-foreground">· missing</span>
                      )}
                      {tabDirty && (
                        <span
                          aria-label="Unsaved edits"
                          className="ml-1.5 inline-block size-1.5 rounded-full bg-primary"
                        />
                      )}
                    </TabsTrigger>
                  );
                })}
              </TabsList>
            </Tabs>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                onClick={() => saveMutation.mutate({ sectionType: active, content: activeContent })}
                disabled={!isDirty || anyBusy}
              >
                {saveMutation.isPending ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Save className="size-4" />
                )}
                Save changes
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  if (isDirty) {
                    setPendingConfirm({
                      title: `Discard unsaved ${SECTION_LABELS[active]} edits?`,
                      description: "This restores the last saved version of this channel.",
                      confirmLabel: "Discard edits",
                      onConfirm: () => setDrafts((prev) => ({ ...prev, [active]: undefined })),
                    });
                    return;
                  }
                  setDrafts((prev) => ({ ...prev, [active]: undefined }));
                }}
                disabled={!isDirty}
              >
                Reset
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  if (isDirty) {
                    setPendingConfirm({
                      title: `Regenerate ${SECTION_LABELS[active]}?`,
                      description:
                        "Regenerating this channel will discard your unsaved edits. The last saved version will be kept in Version history.",
                      confirmLabel: "Discard & regenerate",
                      onConfirm: () => regenerateMutation.mutate(active),
                    });
                    return;
                  }
                  regenerateMutation.mutate(active);
                }}
                disabled={anyBusy}
              >
                {regenerateMutation.isPending ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <RefreshCw className="size-4" />
                )}
                {activeSection ? "Regenerate section" : `Generate ${SECTION_LABELS[active]}`}
              </Button>
              <Button size="sm" variant="ghost" onClick={copySection} disabled={!activeContent}>
                <Copy className="size-4" /> Copy
              </Button>
              <Button
                size="sm"
                variant="ghost"
                disabled={!activeContent}
                onClick={() => {
                  downloadTextFile(
                    `${slugify(campaign.name)}-${active}.md`,
                    sectionToMarkdown(active, activeContent),
                  );
                  toast.success(`${SECTION_LABELS[active]} exported`);
                }}
              >
                <Download className="size-4" /> Download
              </Button>
              {active === "video" && activeContent && (
                <>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={anyBusy}
                    onClick={() => {
                      downloadTextFile(
                        `${slugify(campaign.name)}-video-shot-list.md`,
                        shotListMarkdown(activeContent as VideoContent),
                      );
                      toast.success("Video shot list downloaded");
                    }}
                  >
                    <Download className="size-4" /> Download shot list
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={anyBusy}
                    onClick={() => {
                      downloadTextFile(
                        `${slugify(campaign.name)}-video-prompt-pack.md`,
                        promptPackMarkdown(activeContent as VideoContent),
                      );
                      toast.success("Video prompt pack downloaded");
                    }}
                  >
                    <Download className="size-4" /> Download prompt pack
                  </Button>
                </>
              )}
              {isDirty && (
                <span className="text-xs font-medium text-accent-foreground">Unsaved changes</span>
              )}
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className="text-xs text-muted-foreground">Calendar start date</span>
              <input
                id="calendar-start-date"
                type="date"
                value={formatDate(calendarStartDate)}
                onChange={(e) => {
                  const next = new Date(e.target.value);
                  if (!isNaN(next.getTime())) setCalendarStartDate(next);
                }}
                className="border border-input bg-background rounded-md px-2 py-1 text-sm"
              />
              <Button
                size="sm"
                variant="outline"
                onClick={downloadCampaignCalendar}
                disabled={!hasCalendarContent}
              >
                <Download className="size-4" /> Download calendar
              </Button>
            </div>

            {activeSection && (
              <SectionImprove
                key={active}
                campaignId={id}
                section={active}
                isDirty={isDirty}
                onApplied={() => setDrafts((prev) => ({ ...prev, [active]: undefined }))}
                aiConfigured={aiConfigured}
                externalBusy={anyBusy && !sectionImproving}
                onBusyChange={setSectionImproving}
              />
            )}

            <fieldset disabled={generateAllMutation.isPending || regenerateMutation.isPending || regenerateAssetMutation.isPending || sectionImproving} className="mt-6 min-w-0">
              {activeContent ? (
                <SectionEditor
                  section={active}
                  content={activeContent}
                  savedContent={activeSection?.content}
                  onChange={(next) => setDrafts((prev) => ({ ...prev, [active]: next }))}
                  isDirty={isDirty}
                  campaignSlug={slugify(campaign.name)}
                  busy={anyBusy}
                  regeneratingIndex={regeneratingIndex}
                  onRegenerateItem={
                    active === "ads" || active === "social"
                      ? (index) => {
                          const savedCount =
                            countSectionAssets(active, activeSection?.content) ?? 0;
                          if (index >= savedCount) {
                            toast.error("Save this new item before regenerating it.");
                            return;
                          }
                          if (isDirty) {
                            setPendingConfirm({
                              title: "Regenerate this asset?",
                              description:
                                "Regenerating this asset will discard your unsaved edits in this channel. The last saved version will be kept in Version history.",
                              confirmLabel: "Discard & regenerate",
                              onConfirm: () =>
                                regenerateAssetMutation.mutate({ sectionType: active, index }),
                            });
                            return;
                          }
                          regenerateAssetMutation.mutate({ sectionType: active, index });
                        }
                      : undefined
                  }
                />
              ) : (
                <div className="card-surface p-8 text-center">
                  <p className="text-sm font-medium text-foreground">
                    {SECTION_LABELS[active]} hasn't been generated yet.
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Generate only the missing channels without overwriting your existing edits.
                  </p>
                  <div className="mt-4 flex flex-wrap justify-center gap-2">
                    <Button
                      size="sm"
                      onClick={() => generateMissingMutation.mutate()}
                      disabled={anyBusy}
                    >
                      {generateMissingMutation.isPending ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : (
                        <PlusCircle className="size-4" />
                      )}
                      Generate missing assets ({missingSections.length})
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => regenerateMutation.mutate(active)}
                      disabled={anyBusy}
                    >
                      Generate only {SECTION_LABELS[active]}
                    </Button>
                  </div>
                </div>
              )}
            </fieldset>
          </>
        )}

        <div className="mt-10 grid gap-6 lg:grid-cols-2">
          <NextSteps
            campaignId={id}
            onGenerateAll={handleGenerateAll}
            onSection={(section) => {
              setActive(section);
              scrollToId("campaign-sections");
            }}
            onReview={() => scrollToId("campaign-review")}
            onAsk={() => scrollToId("ask-snapbrief")}
          />
          <div id="ask-snapbrief">
            <AskSnapBrief campaignId={id} />
          </div>
        </div>

        <div id="campaign-review" className="mt-6">
          <CampaignReview
            campaignId={id}
            review={(campaign as unknown as { review?: unknown }).review as never}
            onSection={(section) => {
              setActive(section);
              scrollToId("campaign-sections");
            }}
            onAsk={() => scrollToId("ask-snapbrief")}
          />
        </div>

        <div className="mt-6">
          <CreativeBibleEditor
            campaignId={id}
            creativeBible={
              (campaign as unknown as { creative_bible?: unknown }).creative_bible ?? null
            }
            onDirtyChange={setCreativeBibleDirty}
          />
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <CampaignChecksPanel sections={sections as unknown as CampaignSection[]} />
          <BudgetPlannerPanel />
        </div>
      </div>

      <AlertDialog
        open={navigationBlocker.status === "blocked"}
        onOpenChange={(open) => {
          if (!open && navigationBlocker.status === "blocked") navigationBlocker.reset();
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>You have unsaved edits</AlertDialogTitle>
            <AlertDialogDescription>
              Unsaved changes in{" "}
              {[
                ...dirtySections.map((type) => SECTION_LABELS[type]),
                ...(creativeBibleDirty ? ["Creative Bible"] : []),
              ].join(", ")}{" "}
              will be lost if you leave without saving.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex-wrap gap-2">
            <AlertDialogCancel
              onClick={() => {
                if (navigationBlocker.status === "blocked") navigationBlocker.reset();
              }}
            >
              Stay & keep editing
            </AlertDialogCancel>
            {dirtySections.length > 0 && !creativeBibleDirty && (
              <Button
                variant="secondary"
                disabled={saveAllMutation.isPending}
                onClick={async () => {
                  try {
                    await saveAllMutation.mutateAsync();
                    if (navigationBlocker.status === "blocked") navigationBlocker.proceed();
                  } catch {
                    // Error toast is already displayed by saveAllMutation.
                  }
                }}
              >
                {saveAllMutation.isPending ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Save className="size-4" />
                )}
                Save all & leave
              </Button>
            )}
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                setDrafts({});
                setCreativeBibleDirty(false);
                if (navigationBlocker.status === "blocked") navigationBlocker.proceed();
              }}
            >
              Discard & leave
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={pendingConfirm !== null}
        onOpenChange={(open) => {
          if (!open) setPendingConfirm(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{pendingConfirm?.title}</AlertDialogTitle>
            <AlertDialogDescription>{pendingConfirm?.description}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                const action = pendingConfirm?.onConfirm;
                setPendingConfirm(null);
                action?.();
              }}
            >
              {pendingConfirm?.confirmLabel}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AppShell>
  );
}

function scrollToId(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
}
