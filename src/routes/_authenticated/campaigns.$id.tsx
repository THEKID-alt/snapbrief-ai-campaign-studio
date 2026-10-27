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
  regenerateCampaignSection,
  updateCampaignSection,
} from "@/lib/campaigns.functions";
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
    ],
  }),
  component: CampaignWorkspace,
});

function CampaignWorkspace() {
  const { id } = Route.useParams();
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const fetchCampaign = useServerFn(getCampaign);
  const fetchProfile = useServerFn(getProfile);
  const saveSection = useServerFn(updateCampaignSection);
  const regenerate = useServerFn(regenerateCampaignSection);
  const generateAll = useServerFn(generateCampaignContent);

  const campaignQuery = useQuery({
    queryKey: ["campaign", id],
    queryFn: () => fetchCampaign({ data: { id } }),
  });
  const profileQuery = useQuery({ queryKey: ["profile"], queryFn: () => fetchProfile({}) });

  const [active, setActive] = useState<SectionType>("strategy");
  const [drafts, setDrafts] = useState<Partial<Record<SectionType, unknown>>>({});

  const detail = campaignQuery.data;
  const sections = detail?.sections ?? [];
  const sectionByType = new Map(
    sections.map((section) => [section.section_type as SectionType, section]),
  );
  const activeSection = sectionByType.get(active);
  const activeContent = drafts[active] ?? activeSection?.content;
  const isDirty = drafts[active] !== undefined;

  const saveMutation = useMutation({
    mutationFn: (args: { sectionType: SectionType; content: unknown }) =>
      saveSection({ data: { campaignId: id, ...args } }),
    onSuccess: async (_result, args) => {
      setDrafts((prev) => ({ ...prev, [args.sectionType]: undefined }));
      await queryClient.invalidateQueries({ queryKey: ["campaign", id] });
      toast.success(`${SECTION_LABELS[args.sectionType]} saved`);
    },
    onError: (error: Error) => toast.error("Could not save", { description: error.message }),
  });

  const regenerateMutation = useMutation({
    mutationFn: (sectionType: SectionType) => regenerate({ data: { id, sectionType } }),
    onSuccess: async (_result, sectionType) => {
      setDrafts((prev) => ({ ...prev, [sectionType]: undefined }));
      await queryClient.invalidateQueries({ queryKey: ["campaign", id] });
      toast.success(`${SECTION_LABELS[sectionType]} regenerated`);
    },
    onError: (error: Error) => toast.error("Regeneration failed", { description: error.message }),
  });

  const generateAllMutation = useMutation({
    mutationFn: () => generateAll({ data: { id } }),
    onSuccess: async () => {
      setDrafts({});
      await queryClient.invalidateQueries({ queryKey: ["campaign", id] });
      await queryClient.invalidateQueries({ queryKey: ["campaigns"] });
      toast.success("Campaign generated");
    },
    onError: (error: Error) => toast.error("Generation failed", { description: error.message }),
  });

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
          <Button asChild className="mt-6" variant="outline">
            <Link to="/dashboard">Back to dashboard</Link>
          </Button>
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
          content: s.content,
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
              {campaign.product?.name} · {campaign.objective?.primary} · {campaign.style?.preset}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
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
              disabled={
                generateAllMutation.isPending ||
                saveMutation.isPending ||
                regenerateMutation.isPending
              }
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

        {sections.length === 0 ? (
          <div className="card-surface mt-8 p-10 text-center">
            <h2 className="text-lg font-semibold">Nothing generated yet</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Run a generation to create strategy, ads, social posts, email, video script and
              landing copy.
            </p>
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
                {SECTION_TYPES.map((type) => (
                  <TabsTrigger key={type} value={type} disabled={!sectionByType.has(type)}>
                    {SECTION_LABELS[type]}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                onClick={() => saveMutation.mutate({ sectionType: active, content: activeContent })}
                disabled={
                  !isDirty ||
                  saveMutation.isPending ||
                  generateAllMutation.isPending ||
                  regenerateMutation.isPending
                }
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
                disabled={
                  regenerateMutation.isPending ||
                  generateAllMutation.isPending ||
                  saveMutation.isPending
                }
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
              />
            )}

            <div className="mt-6">
              {activeContent ? (
                <SectionEditor
                  section={active}
                  content={activeContent}
                  onChange={(next) => setDrafts((prev) => ({ ...prev, [active]: next }))}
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
