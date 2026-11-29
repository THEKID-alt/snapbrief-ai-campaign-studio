import { AppShell } from "@/components/app/AppShell";
import { DemoNotice } from "@/components/DemoNotice";
import { AskSnapBrief } from "@/components/campaign/AskSnapBrief";
import { CampaignReview } from "@/components/campaign/CampaignReview";
import { CreativeBibleEditor } from "@/components/campaign/CreativeBibleEditor";
import { NextSteps } from "@/components/campaign/NextSteps";
import { SectionEditor } from "@/components/workspace/SectionEditor";
import { SectionImprove } from "@/components/workspace/SectionImprove";
import { CampaignNav } from "@/components/campaign/CampaignNav";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/hooks/useAuth";
import {
  SECTION_LABELS,
  SECTION_TYPES,
  type CampaignRecord,
  type SectionType,
} from "@/lib/campaign-schema";
import {
  generateCampaignContent,
  getCampaign,
  regenerateCampaignAsset,
  regenerateCampaignSection,
  updateCampaignSection,
} from "@/lib/campaigns.functions";
import { countSectionAssets } from "@/lib/channels/registry";
import { getProviderStatus } from "@/lib/director.functions";
import {
  campaignToMarkdown,
  copyToClipboard,
  downloadTextFile,
  sectionToMarkdown,
  slugify,
} from "@/lib/export";
import { getProfile } from "@/lib/profile.functions";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  AlertTriangle,
  ArrowLeft,
  Compass,
  Copy,
  Download,
  Loader2,
  RefreshCw,
  Save,
  Sparkles,
  Wand2,
} from "lucide-react";
import { useEffect, useState } from "react";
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

  const campaignQuery = useQuery({
    queryKey: ["campaign", id],
    queryFn: () => fetchCampaign({ data: { id } }),
  });
  const profileQuery = useQuery({ queryKey: ["profile"], queryFn: () => fetchProfile({}) });
  const providerQuery = useQuery({ queryKey: ["providers"], queryFn: () => fetchProviders({}) });
  const aiConfigured = providerQuery.data?.some((p) => p.id === "gemini" && p.configured) ?? true;

  const [active, setActive] = useState<SectionType>("strategy");
  const [drafts, setDrafts] = useState<Partial<Record<SectionType, unknown>>>({});
  const [regeneratingIndex, setRegeneratingIndex] = useState<number | null>(null);

  const detail = campaignQuery.data;
  const sections = detail?.sections ?? [];
  const sectionByType = new Map(
    sections.map((section) => [section.section_type as SectionType, section]),
  );
  const activeSection = sectionByType.get(active);
  const activeContent = drafts[active] ?? activeSection?.content;
  const isDirty = drafts[active] !== undefined;
  const dirtySections = SECTION_TYPES.filter((type) => drafts[type] !== undefined);

  useEffect(() => {
    if (dirtySections.length === 0) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirtySections.length]);

  const saveMutation = useMutation({
    mutationFn: (args: { sectionType: SectionType; content: unknown }) =>
      saveSection({ data: { campaignId: id, ...args } }),
    onSuccess: async (_result, args) => {
      setDrafts((prev) => ({ ...prev, [args.sectionType]: undefined }));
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
          setDrafts((prev) => ({ ...prev, [sectionType]: undefined }));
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
    onError: (error: Error) => toast.error("Regeneration failed", { description: error.message }),
  });

  const regenerateAssetMutation = useMutation({
    mutationFn: (args: { sectionType: "ads" | "social"; index: number }) =>
      regenerateAssetFn({ data: { id, ...args } }),
    onMutate: (args) => setRegeneratingIndex(args.index),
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
    onError: (error: Error) =>
      toast.error("Asset regeneration failed", { description: error.message }),
  });

  const generateAllMutation = useMutation({
    mutationFn: () => generateAll({ data: { id } }),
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
    onError: (error: Error) => toast.error("Generation failed", { description: error.message }),
  });

  const anyBusy =
    generateAllMutation.isPending ||
    saveMutation.isPending ||
    saveAllMutation.isPending ||
    regenerateMutation.isPending ||
    regenerateAssetMutation.isPending;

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
              {dirtySections.length > 0
                ? `Unsaved changes in ${dirtySections.length} channel${dirtySections.length === 1 ? "" : "s"}`
                : `Saved · updated ${new Date(campaign.updated_at).toLocaleString()}`}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {dirtySections.length > 1 && (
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
                Save all edits ({dirtySections.length})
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
            <Button
              onClick={() => {
                if (
                  Object.values(drafts).some((value) => value !== undefined) &&
                  !window.confirm("Regenerate all and discard unsaved edits?")
                )
                  return;
                generateAllMutation.mutate();
              }}
              disabled={anyBusy}
            >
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
                </p>
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={() => generateAllMutation.mutate()}
                disabled={anyBusy}
              >
                <RefreshCw className="size-4" /> Retry generation
              </Button>
            </div>
          )}

        {generateAllMutation.isPending && (
          <div
            role="status"
            className="mt-6 flex items-center gap-3 rounded-xl border border-primary/30 bg-primary/5 p-4 text-sm"
          >
            <Loader2 className="size-4 shrink-0 animate-spin text-primary" />
            <p>
              Generating strategy, paid ads, social posts, email, video storyboard, and landing page
              copy…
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
                  return (
                    <TabsTrigger key={type} value={type} disabled={!sectionByType.has(type)}>
                      {SECTION_LABELS[type]}
                      {assetCount !== null && (
                        <span className="ml-1.5 text-xs text-muted-foreground">({assetCount})</span>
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
                onClick={() => setDrafts((prev) => ({ ...prev, [active]: undefined }))}
                disabled={!isDirty}
              >
                Reset
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  if (
                    isDirty &&
                    !window.confirm("Regenerate this section and discard unsaved edits?")
                  )
                    return;
                  regenerateMutation.mutate(active);
                }}
                disabled={anyBusy}
              >
                {regenerateMutation.isPending ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <RefreshCw className="size-4" />
                )}
                Regenerate section
              </Button>
              <Button size="sm" variant="ghost" onClick={copySection}>
                <Copy className="size-4" /> Copy
              </Button>
              <Button
                size="sm"
                variant="ghost"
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
              {isDirty && (
                <span className="text-xs font-medium text-accent-foreground">Unsaved changes</span>
              )}
            </div>

            {activeSection && (
              <SectionImprove
                campaignId={id}
                section={active}
                isDirty={isDirty}
                onApplied={() => setDrafts((prev) => ({ ...prev, [active]: undefined }))}
                aiConfigured={aiConfigured}
              />
            )}

            <div className="mt-6">
              {activeContent ? (
                <SectionEditor
                  section={active}
                  content={activeContent}
                  onChange={(next) => setDrafts((prev) => ({ ...prev, [active]: next }))}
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
                          if (
                            isDirty &&
                            !window.confirm(
                              "Regenerating this asset will discard unsaved edits in this channel. Continue?",
                            )
                          )
                            return;
                          regenerateAssetMutation.mutate({ sectionType: active, index });
                        }
                      : undefined
                  }
                />
              ) : (
                <div className="card-surface p-8 text-center text-sm text-muted-foreground">
                  This section hasn't been generated yet.
                </div>
              )}
            </div>
          </>
        )}

        <div className="mt-10 grid gap-6 lg:grid-cols-2">
          <NextSteps
            campaignId={id}
            onGenerateAll={() => generateAllMutation.mutate()}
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
          />
        </div>
      </div>
    </AppShell>
  );
}

function scrollToId(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
}
