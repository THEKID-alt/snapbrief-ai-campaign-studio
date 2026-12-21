import { AppShell } from "@/components/app/AppShell";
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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/hooks/useAuth";
import { getProviderStatus } from "@/lib/director.functions";
import { copyToClipboard } from "@/lib/export";
import { clearSubmittedDraft } from "@/lib/draft-save";
import {
  getPlatformState,
  runPlatformAdaptations,
  savePlatformAdaptation,
  runConsistencyCheck,
  runCampaignHealth,
  improveAdaptationFn,
} from "@/lib/platform.functions";
import { improveSectionFn } from "@/lib/sections.functions";
import {
  CONSISTENCY_DIMENSIONS,
  CONSISTENCY_DIMENSION_DESCRIPTIONS,
  CONSISTENCY_LABELS,
  HEALTH_DIMENSIONS,
  HEALTH_DIMENSION_DESCRIPTIONS,
  HEALTH_LABELS,
  PLATFORMS,
  PLATFORM_LABELS,
  PLATFORM_SUPPORTS_HASHTAGS,
  type PlatformId,
  type PlatformAdaptation,
} from "@/lib/platform-schema";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useBlocker } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Copy } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/platforms/$id")({
  head: () => ({
    meta: [
      { title: "Platforms & campaign health — SnapBrief" },
      {
        name: "description",
        content: "Adapt campaign copy and review cross-platform consistency and campaign health.",
      },
      { property: "og:title", content: "SnapBrief platforms & campaign health" },
      {
        property: "og:description",
        content: "Saved platform adaptations and campaign quality reviews.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: PlatformsPage,
});

function PlatformsPage() {
  const { id } = Route.useParams();
  return <PlatformsEditor key={id} id={id} />;
}

function PlatformsEditor({ id }: { id: string }) {
  const { user } = useAuth();
  const client = useQueryClient();
  const fetch = useServerFn(getPlatformState);
  const providers = useServerFn(getProviderStatus);
  const adapt = useServerFn(runPlatformAdaptations);
  const save = useServerFn(savePlatformAdaptation);
  const consistency = useServerFn(runConsistencyCheck);
  const health = useServerFn(runCampaignHealth);
  const [selected, setSelected] = useState<PlatformId[]>(["instagram", "email"]);
  const [drafts, setDrafts] = useState<Partial<Record<PlatformId, PlatformAdaptation>>>({});
  const [hashtagInputs, setHashtagInputs] = useState<Partial<Record<PlatformId, string>>>({});
  const draftsRef = useRef(drafts);
  draftsRef.current = drafts;

  useEffect(() => {
    setDrafts({});
    setHashtagInputs({});
  }, [id]);

  const query = useQuery({ queryKey: ["platforms", id], queryFn: () => fetch({ data: { id } }) });
  const providerQuery = useQuery({ queryKey: ["providers"], queryFn: () => providers({}) });
  const configured = providerQuery.data?.some((p) => p.id === "gemini" && p.configured) ?? false;
  const adaptations = query.data?.adaptations ?? [];
  const dirtyPlatforms = adaptations
    .filter((item) => {
      const draft = drafts[item.platform];
      return draft !== undefined && JSON.stringify(draft) !== JSON.stringify(item);
    })
    .map((item) => item.platform);
  const hasUnsavedAdaptations = dirtyPlatforms.length > 0;

  const navigationBlocker = useBlocker({
    shouldBlockFn: () => hasUnsavedAdaptations,
    enableBeforeUnload: () => hasUnsavedAdaptations,
    withResolver: true,
  });

  const mutation = useMutation({
    mutationFn: async (action: "adapt" | "consistency" | "health" | PlatformAdaptation) => {
      if (action === "adapt") return adapt({ data: { id, platforms: selected } });
      if (action === "consistency") return consistency({ data: { id } });
      if (action === "health") return health({ data: { id } });
      return save({ data: { id, adaptation: action } });
    },
    onSuccess: async (_data, action) => {
      if (action === "adapt") {
        // Fresh AI output replaced these platforms — drop any stale local drafts
        // so the new copy is visible instead of the old unsaved text.
        setDrafts((prev) => {
          const next = { ...prev };
          for (const platform of selected) delete next[platform];
          return next;
        });
        setHashtagInputs((prev) => {
          const next = { ...prev };
          for (const platform of selected) delete next[platform];
          return next;
        });
      } else if (typeof action !== "string") {
        if (clearSubmittedDraft(draftsRef.current[action.platform], action) === undefined) {
          setHashtagInputs((prev) => ({ ...prev, [action.platform]: undefined }));
        }
        setDrafts((prev) => {
          return { ...prev, [action.platform]: clearSubmittedDraft(prev[action.platform], action) };
        });
      }
      await client.invalidateQueries({ queryKey: ["platforms", id] });
      toast.success("Campaign updated");
    },
    onError: (error: Error) =>
      toast.error("Could not update campaign", { description: error.message }),
  });
  const SECTION_TARGETS = ["strategy", "ads", "social", "email", "video", "landing"] as const;
  type SectionTarget = (typeof SECTION_TARGETS)[number];
  const improveSection = useServerFn(improveSectionFn);
  const improveSectionMutation = useMutation({
    mutationFn: (args: { sectionType: SectionTarget; instruction: string }) =>
      improveSection({
        data: { campaignId: id, sectionType: args.sectionType, instruction: args.instruction },
      }),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ["campaign", id] });
      toast.success("Section improved", {
        description: "The previous version was saved to the section history.",
      });
    },
    onError: (error: Error) =>
      toast.error("Could not improve the section", { description: error.message }),
  });
  const improve = useServerFn(improveAdaptationFn);
  const improveMutation = useMutation({
    mutationFn: (args: { platform: PlatformId; instruction: string }) =>
      improve({ data: { id, ...args } }),
    onSuccess: async (_d, args) => {
      setDrafts((prev) => ({ ...prev, [args.platform]: undefined }));
      setHashtagInputs((prev) => ({ ...prev, [args.platform]: undefined }));
      await client.invalidateQueries({ queryKey: ["platforms", id] });
      toast.success("Adaptation improved");
    },
    onError: (error: Error) =>
      toast.error("Could not improve adaptation", { description: error.message }),
  });
  return (
    <AppShell email={user?.email ?? null}>
      <div className="mx-auto max-w-5xl">
        <CampaignNav id={id} current="platforms" />
        <h1 className="mt-6 text-3xl font-semibold">Platforms & health</h1>
        {query.isPending ? (
          <p className="mt-6 text-muted-foreground">Loading campaign…</p>
        ) : query.isError ? (
          <div role="alert" className="mt-6">
            <p>{query.error.message}</p>
            <Button variant="outline" onClick={() => query.refetch()}>
              Try again
            </Button>
          </div>
        ) : (
          <>
            <p className="mt-2 text-muted-foreground">{query.data.name}</p>
            {!configured && (
              <p className="mt-6 text-sm text-muted-foreground">
                Live AI is not configured. Saved content remains editable; AI reviews and
                adaptations are unavailable.
              </p>
            )}
            <section className="mt-8 space-y-4 border-t border-border pt-6">
              <h2 className="text-xl font-semibold">Platform adaptations</h2>
              <div className="flex flex-wrap gap-2">
                {PLATFORMS.map((p) => (
                  <Button
                    key={p}
                    disabled={mutation.isPending || improveMutation.isPending}
                    variant={selected.includes(p) ? "secondary" : "outline"}
                    aria-pressed={selected.includes(p)}
                    onClick={() =>
                      setSelected((prev) =>
                        prev.includes(p) ? prev.filter((v) => v !== p) : [...prev, p],
                      )
                    }
                  >
                    {PLATFORM_LABELS[p]}
                  </Button>
                ))}
              </div>
              <Button
                disabled={
                  !configured ||
                  selected.length === 0 ||
                  mutation.isPending ||
                  improveMutation.isPending
                }
                onClick={() => {
                  const existing = selected.filter((p) =>
                    query.data.adaptations.some((item) => item.platform === p),
                  );
                  const unsavedSelected = selected.filter((p) => dirtyPlatforms.includes(p));
                  if (
                    (existing.length === 0 && unsavedSelected.length === 0) ||
                    window.confirm(
                      `Regenerating replaces the saved ${existing
                        .map((p) => PLATFORM_LABELS[p])
                        .join(", ")} adaptation${existing.length === 1 ? "" : "s"}${
                        unsavedSelected.length > 0 ? " and discards your unsaved edits" : ""
                      }. Continue?`,
                    )
                  )
                    mutation.mutate("adapt");
                }}
              >
                Generate adaptations
              </Button>
              {query.data.adaptations.length === 0 && (
                <p className="text-sm text-muted-foreground">
                  No adaptations yet. Choose platforms and generate.
                </p>
              )}
              {query.data.adaptations.map((item) => {
                const draft = drafts[item.platform] ?? item;
                const dirty = JSON.stringify(draft) !== JSON.stringify(item);
                const bodyMissing = !draft.body.trim();
                const supportsHashtags = PLATFORM_SUPPORTS_HASHTAGS[item.platform];
                const hashtagValue = hashtagInputs[item.platform] ?? draft.hashtags.join(" ");
                return (
                  <fieldset
                    key={item.platform}
                    disabled={
                      (mutation.isPending && mutation.variables === "adapt") ||
                      improveMutation.isPending
                    }
                    className="min-w-0 space-y-3 border-t border-border py-5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-semibold">{PLATFORM_LABELS[item.platform]}</h3>
                        {item.edited && <Badge variant="secondary">Owner-edited</Badge>}
                        {dirty && <Badge variant="outline">Unsaved changes</Badge>}
                      </div>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={async () => {
                          const parts = [
                            draft.headline,
                            draft.body,
                            draft.cta,
                            supportsHashtags && draft.hashtags.length
                              ? draft.hashtags.join(" ")
                              : "",
                          ].filter(Boolean);
                          const ok = await copyToClipboard(parts.join("\n\n"));
                          if (ok) toast.success(`${PLATFORM_LABELS[item.platform]} copied`);
                          else toast.error("Copy failed — your browser blocked clipboard access");
                        }}
                      >
                        <Copy className="size-4" /> Copy
                      </Button>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1.5 block text-sm" htmlFor={`${item.platform}-format`}>
                          Format
                        </label>
                        <Input
                          id={`${item.platform}-format`}
                          value={draft.format}
                          onChange={(e) =>
                            setDrafts((prev) => ({
                              ...prev,
                              [item.platform]: { ...draft, format: e.target.value },
                            }))
                          }
                        />
                      </div>
                      <div>
                        <label className="mb-1.5 block text-sm" htmlFor={`${item.platform}-tone`}>
                          Tone
                        </label>
                        <Input
                          id={`${item.platform}-tone`}
                          value={draft.tone}
                          onChange={(e) =>
                            setDrafts((prev) => ({
                              ...prev,
                              [item.platform]: { ...draft, tone: e.target.value },
                            }))
                          }
                        />
                      </div>
                    </div>
                    {(["headline", "body", "cta"] as const).map((key) => (
                      <div key={key}>
                        <label
                          className="mb-2 block text-sm capitalize"
                          htmlFor={`${item.platform}-${key}`}
                        >
                          {key}
                        </label>
                        <Textarea
                          id={`${item.platform}-${key}`}
                          value={draft[key]}
                          aria-invalid={key === "body" && bodyMissing}
                          onChange={(e) =>
                            setDrafts((prev) => ({
                              ...prev,
                              [item.platform]: { ...draft, [key]: e.target.value },
                            }))
                          }
                        />
                      </div>
                    ))}
                    {supportsHashtags ? (
                      <div>
                        <label
                          className="mb-1.5 block text-sm"
                          htmlFor={`${item.platform}-hashtags`}
                        >
                          Hashtags
                        </label>
                        <Input
                          id={`${item.platform}-hashtags`}
                          placeholder="#brand #campaign"
                          value={hashtagValue}
                          onChange={(e) => {
                            const raw = e.target.value;
                            setHashtagInputs((prev) => ({ ...prev, [item.platform]: raw }));
                            const parsedTags = raw
                              .split(/[\s,]+/)
                              .map((tag) => tag.trim())
                              .filter(Boolean);
                            setDrafts((prev) => ({
                              ...prev,
                              [item.platform]: { ...draft, hashtags: parsedTags },
                            }));
                          }}
                        />
                        <p className="mt-1 text-xs text-muted-foreground">
                          Separate with spaces or commas. Saved tags are normalized with a leading #
                          and deduplicated.
                        </p>
                      </div>
                    ) : (
                      <p className="text-xs text-muted-foreground">
                        Hashtags are omitted for {PLATFORM_LABELS[item.platform]}.
                      </p>
                    )}
                    <div>
                      <label className="mb-1.5 block text-sm" htmlFor={`${item.platform}-notes`}>
                        Platform notes
                      </label>
                      <Textarea
                        id={`${item.platform}-notes`}
                        rows={2}
                        value={draft.notes}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            [item.platform]: { ...draft, notes: e.target.value },
                          }))
                        }
                      />
                    </div>
                    {bodyMissing && (
                      <p role="alert" className="text-xs text-destructive">
                        Add body copy for {PLATFORM_LABELS[item.platform]} before saving.
                      </p>
                    )}
                    <div className="flex flex-wrap gap-2">
                      <Button
                        disabled={
                          !dirty || bodyMissing || mutation.isPending || improveMutation.isPending
                        }
                        onClick={() => {
                          if (bodyMissing) {
                            toast.error(
                              `Add body copy for ${PLATFORM_LABELS[item.platform]} before saving.`,
                            );
                            return;
                          }
                          mutation.mutate(draft);
                        }}
                      >
                        Save edits
                      </Button>
                      <Button
                        variant="outline"
                        disabled={!configured || mutation.isPending || improveMutation.isPending}
                        onClick={() => {
                          const instruction = window.prompt(
                            "How should this adaptation improve?",
                            "Make it more specific and native to the platform",
                          );
                          if (
                            instruction &&
                            instruction.trim().length >= 2 &&
                            (!dirty || window.confirm("Discard unsaved edits?"))
                          )
                            improveMutation.mutate({
                              platform: item.platform,
                              instruction: instruction.trim(),
                            });
                        }}
                      >
                        Make it better
                      </Button>
                    </div>
                  </fieldset>
                );
              })}
            </section>
            <section className="mt-8 space-y-4 border-t border-border pt-6">
              <h2 className="text-xl font-semibold">Cross-platform consistency</h2>
              <p className="text-sm text-muted-foreground">
                Scores reflect brand, message, and product alignment across saved adaptations — no
                campaign performance metrics are measured.
              </p>
              <Button
                variant="outline"
                disabled={!configured || query.data.adaptations.length < 2 || mutation.isPending}
                onClick={() => mutation.mutate("consistency")}
              >
                Check consistency
              </Button>
              {query.data.consistency &&
                query.data.adaptationsUpdatedAt > query.data.consistency.updatedAt && (
                  <p role="status" className="text-sm text-accent-foreground">
                    Adaptations changed after this check — re-run it for a current result.
                  </p>
                )}
              {query.data.consistency && (
                <>
                  <p>
                    {query.data.consistency.score}/100 · {query.data.consistency.summary}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    Checked {query.data.consistency.platformsChecked.length} platforms (
                    {query.data.consistency.platformsChecked
                      .map((p) => PLATFORM_LABELS[p as PlatformId] ?? p)
                      .join(", ")}
                    )
                    {query.data.consistency.updatedAt &&
                      ` · ${new Date(query.data.consistency.updatedAt).toLocaleString()}`}
                  </p>
                  <dl className="grid gap-3 sm:grid-cols-3">
                    {CONSISTENCY_DIMENSIONS.map((key) => (
                      <div key={key} className="rounded-lg border border-border p-3">
                        <dt className="text-sm text-muted-foreground">{CONSISTENCY_LABELS[key]}</dt>
                        <dd className="mt-0.5 font-semibold">
                          {query.data.consistency?.scores[key]}/100
                        </dd>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {query.data.consistency?.dimensionNotes?.[key] ||
                            CONSISTENCY_DIMENSION_DESCRIPTIONS[key]}
                        </p>
                      </div>
                    ))}
                  </dl>
                  {query.data.consistency.intentionalDifferences.map((difference, i) => (
                    <p key={i} className="text-sm">
                      Intentional difference: {difference}
                    </p>
                  ))}
                  {query.data.consistency.issues.map((issue, i) => (
                    <p key={i} className="text-sm">
                      [{issue.severity}] {CONSISTENCY_LABELS[issue.dimension]} ·{" "}
                      {PLATFORM_LABELS[issue.platform as PlatformId] ?? issue.platform}
                      {issue.intentional ? " (intentional)" : ""}: {issue.problem} {issue.fix}
                    </p>
                  ))}
                </>
              )}
            </section>
            <section className="mt-8 space-y-4 border-t border-border pt-6">
              <h2 className="text-xl font-semibold">Campaign health</h2>
              <p className="text-sm text-muted-foreground">
                Scores and recommendations are creative hypotheses from the AI review — SnapBrief
                does not measure real campaign performance.
              </p>
              <Button
                variant="outline"
                disabled={!configured || mutation.isPending}
                onClick={() => mutation.mutate("health")}
              >
                Review campaign
              </Button>
              {query.data.healthHistory.map((review, i) => (
                <div key={`${review.createdAt}-${i}`} className="space-y-2">
                  <p className="font-semibold">
                    {review.score}/100 ·{" "}
                    {review.sectionsReviewed > 0 ? `${review.sectionsReviewed} sections · ` : ""}
                    {review.createdAt
                      ? new Date(review.createdAt).toLocaleString()
                      : "Saved review"}
                  </p>
                  {review.demoData && (
                    <p className="text-sm text-accent-foreground">Review includes demo data.</p>
                  )}
                  <p className="text-sm">{review.summary}</p>
                  <dl className="grid gap-3 sm:grid-cols-3">
                    {HEALTH_DIMENSIONS.map((key) => (
                      <div key={key} className="rounded-lg border border-border p-3">
                        <dt className="text-sm text-muted-foreground">{HEALTH_LABELS[key]}</dt>
                        <dd className="mt-0.5 font-semibold">{review.dimensions[key]}/100</dd>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {review.dimensionNotes?.[key] || HEALTH_DIMENSION_DESCRIPTIONS[key]}
                        </p>
                      </div>
                    ))}
                  </dl>
                  {review.strengths.map((text, i) => (
                    <p key={`strength-${i}`} className="text-sm">
                      Strength: {text}
                    </p>
                  ))}
                  {review.weaknesses.map((text, i) => (
                    <p key={`weakness-${i}`} className="text-sm">
                      Weakness: {text}
                    </p>
                  ))}
                  {review.warnings.map((text, i) => (
                    <p key={`warning-${i}`} className="text-sm text-destructive">
                      Warning: {text}
                    </p>
                  ))}
                  {review.recommendations.map((r, j) => (
                    <div key={j} className="space-y-1 text-sm text-muted-foreground">
                      <p>
                        [{r.priority}] {r.title}: {r.detail} (creative hypothesis)
                      </p>
                      {SECTION_TARGETS.includes(r.target as SectionTarget) && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={!configured || improveSectionMutation.isPending}
                          onClick={() =>
                            improveSectionMutation.mutate({
                              sectionType: r.target as SectionTarget,
                              instruction: `Health review recommendation: ${r.title}. ${r.detail}`,
                            })
                          }
                        >
                          Improve {r.target} section
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              ))}
            </section>
          </>
        )}
      </div>
      <AlertDialog
        open={navigationBlocker.status === "blocked"}
        onOpenChange={(open) => {
          if (!open && navigationBlocker.status === "blocked") navigationBlocker.reset();
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>You have unsaved platform edits</AlertDialogTitle>
            <AlertDialogDescription>
              Unsaved changes in{" "}
              {dirtyPlatforms.map((platform) => PLATFORM_LABELS[platform]).join(", ")} will be lost
              if you leave without saving.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              onClick={() => {
                if (navigationBlocker.status === "blocked") navigationBlocker.reset();
              }}
            >
              Stay & keep editing
            </AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                setDrafts({});
                setHashtagInputs({});
                if (navigationBlocker.status === "blocked") navigationBlocker.proceed();
              }}
            >
              Discard & leave
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AppShell>
  );
}
