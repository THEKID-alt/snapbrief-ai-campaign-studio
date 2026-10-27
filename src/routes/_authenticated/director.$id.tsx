import { AppShell } from "@/components/app/AppShell";
import { CampaignNav } from "@/components/campaign/CampaignNav";
import { PersonaEditor } from "@/components/campaign/PersonaEditor";
import { TextAreaField, TextField } from "@/components/campaign/fields";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/hooks/useAuth";
import { getProviderStatus } from "@/lib/director.functions";
import {
  getLabState,
  regeneratePlanSection,
  runProductionPlan,
  saveProductionPlan,
} from "@/lib/lab.functions";
import {
  ASPECT_RATIOS,
  DURATIONS,
  PLAN_PARTS,
  PLAN_PART_LABELS,
  emptyPlan,
  type PlanPart,
  type ProductionPlan,
} from "@/lib/production-schema";
import { getProfile } from "@/lib/profile.functions";
import { copyToClipboard } from "@/lib/export";
import { cn } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, Copy, Loader2, RefreshCw, Save, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/director/$id")({
  head: () => ({
    meta: [
      { title: "AI Director — SnapBrief" },
      {
        name: "description",
        content:
          "Turn your campaign into a full production plan: concept, hook, script, storyboard, shot list, sound and CTA.",
      },
      { property: "og:title", content: "SnapBrief AI Director" },
      {
        property: "og:description",
        content:
          "A real production plan for your commercial: storyboard, shot list, camera, lighting and sound.",
      },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: DirectorPage,
});

const TEXT_FIELDS: Array<{ key: keyof ProductionPlan; label: string; rows?: number }> = [
  { key: "concept", label: "Concept", rows: 4 },
  { key: "hook", label: "Hook", rows: 2 },
  { key: "script", label: "Script", rows: 8 },
  { key: "cameraDirection", label: "Camera direction", rows: 3 },
  { key: "lighting", label: "Lighting", rows: 3 },
  { key: "pacing", label: "Pacing", rows: 2 },
  { key: "transitions", label: "Transitions", rows: 2 },
  { key: "productPlacement", label: "Product placement", rows: 3 },
  { key: "onScreenText", label: "On-screen text", rows: 3 },
  { key: "voiceoverDirection", label: "Voiceover direction", rows: 3 },
  { key: "musicDirection", label: "Music direction", rows: 3 },
  { key: "soundDesign", label: "Sound design", rows: 3 },
  { key: "finalCta", label: "Final CTA", rows: 2 },
];

function DirectorPage() {
  const { id } = Route.useParams();
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const fetchState = useServerFn(getLabState);
  const fetchProfile = useServerFn(getProfile);
  const fetchProviders = useServerFn(getProviderStatus);
  const runPlan = useServerFn(runProductionPlan);
  const regeneratePart = useServerFn(regeneratePlanSection);
  const savePlan = useServerFn(saveProductionPlan);

  const stateQuery = useQuery({
    queryKey: ["lab", id],
    queryFn: () => fetchState({ data: { id } }),
  });
  const profileQuery = useQuery({ queryKey: ["profile"], queryFn: () => fetchProfile({}) });
  const providerQuery = useQuery({ queryKey: ["providers"], queryFn: () => fetchProviders({}) });

  const textProvider = (providerQuery.data ?? []).find((p) => p.id === "gemini");
  const textConfigured = Boolean(textProvider?.configured);

  const [duration, setDuration] = useState<number>(15);
  const [aspect, setAspect] = useState<string>("16:9");
  const [instruction, setInstruction] = useState("");
  const [draft, setDraft] = useState<ProductionPlan | null>(null);
  const [busyPart, setBusyPart] = useState<PlanPart | null>(null);

  const serverPlan = stateQuery.data?.plan ?? null;

  useEffect(() => {
    if (serverPlan) {
      setDraft(serverPlan);
      setDuration(serverPlan.durationSeconds || 15);
      setAspect(serverPlan.aspectRatio || "16:9");
    }
  }, [stateQuery.dataUpdatedAt, serverPlan]);

  const plan = draft;
  const dirty = Boolean(plan && serverPlan && JSON.stringify(plan) !== JSON.stringify(serverPlan));

  const generateMutation = useMutation({
    mutationFn: () =>
      runPlan({
        data: {
          id,
          durationSeconds: duration,
          aspectRatio: aspect,
          ...(instruction.trim() ? { instruction: instruction.trim() } : {}),
        },
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["lab", id] });
      toast.success("Production plan ready");
    },
    onError: (error: Error) =>
      toast.error("Could not build the plan", { description: error.message }),
  });

  const regenerateMutation = useMutation({
    mutationFn: (part: PlanPart) =>
      regeneratePart({
        data: { id, part, ...(instruction.trim() ? { instruction: instruction.trim() } : {}) },
      }),
    onSuccess: async (_data, part) => {
      await queryClient.invalidateQueries({ queryKey: ["lab", id] });
      toast.success(`${PLAN_PART_LABELS[part]} regenerated`);
    },
    onError: (error: Error) => toast.error("Regeneration failed", { description: error.message }),
    onSettled: () => setBusyPart(null),
  });

  const saveMutation = useMutation({
    mutationFn: () => savePlan({ data: { id, plan } }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["lab", id] });
      toast.success("Plan saved");
    },
    onError: (error: Error) => toast.error("Could not save", { description: error.message }),
  });

  const set = (key: keyof ProductionPlan, value: unknown) =>
    setDraft((prev) => (prev ? ({ ...prev, [key]: value } as ProductionPlan) : prev));

  const shell = (children: React.ReactNode) => (
    <AppShell email={user?.email ?? null} name={profileQuery.data?.full_name ?? null}>
      <div className="mx-auto w-full max-w-5xl">
        <Button asChild variant="ghost" size="sm" className="-ml-2">
          <Link to="/campaigns/$id" params={{ id }}>
            <ArrowLeft className="size-4" /> Campaign workspace
          </Link>
        </Button>
        <CampaignNav id={id} current="director" />
        {children}
      </div>
    </AppShell>
  );

  if (stateQuery.isLoading) {
    return shell(
      <div className="mt-8 space-y-4">
        <Skeleton className="h-10 w-72 rounded-lg" />
        <Skeleton className="h-64 rounded-2xl" />
      </div>,
    );
  }

  if (stateQuery.isError) {
    return shell(
      <div className="card-surface mt-8 p-10 text-center">
        <h1 className="text-lg font-semibold">Campaign unavailable</h1>
        <p className="mt-2 text-sm text-muted-foreground">{(stateQuery.error as Error).message}</p>
      </div>,
    );
  }

  return shell(
    <>
      <header className="mt-6">
        <h1 className="text-3xl font-semibold tracking-tight">AI Director</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          A real production plan for {stateQuery.data?.name}: concept, hook, script, storyboard,
          shot list, camera, lighting, sound and CTA. Everything here is editable and saved to your
          campaign.
        </p>
      </header>

      {!textConfigured && (
        <div className="mt-6 rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-sm">
          <p className="font-semibold text-destructive">
            NOT CONFIGURED — AI text generation unavailable
          </p>
          <p className="mt-1 text-muted-foreground">
            Add {textProvider?.requiredSecrets?.join(" or ") ?? "LOVABLE_API_KEY"} in Project
            Settings → Secrets. Nothing is invented while the provider is missing.
          </p>
        </div>
      )}

      <section className="card-surface mt-6 space-y-4 p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <p className="text-sm font-medium">Duration</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {DURATIONS.map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={duration === value}
                  onClick={() => setDuration(value)}
                  className={cn(
                    "rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors",
                    duration === value
                      ? "border-primary bg-secondary text-secondary-foreground"
                      : "border-border text-muted-foreground hover:text-foreground",
                  )}
                >
                  {value}s
                </button>
              ))}
            </div>
          </div>
          <div>
            <p className="text-sm font-medium">Aspect ratio</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {ASPECT_RATIOS.map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={aspect === value}
                  onClick={() => setAspect(value)}
                  className={cn(
                    "rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors",
                    aspect === value
                      ? "border-primary bg-secondary text-secondary-foreground"
                      : "border-border text-muted-foreground hover:text-foreground",
                  )}
                >
                  {value}
                </button>
              ))}
            </div>
          </div>
        </div>

        <TextAreaField
          id="director-instruction"
          label="Direction for the AI (optional)"
          rows={2}
          value={instruction}
          onChange={setInstruction}
          placeholder="e.g. keep it handheld and unpolished, focus on the texture of the product"
          hint="Applies to full generation and to individual part regeneration."
        />

        <div className="flex flex-wrap gap-2">
          <Button
            onClick={() => generateMutation.mutate()}
            disabled={!textConfigured || generateMutation.isPending}
          >
            {generateMutation.isPending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Sparkles className="size-4" />
            )}
            {plan ? "Rebuild plan" : "Build production plan"}
          </Button>
          <Button
            variant="outline"
            onClick={() => saveMutation.mutate()}
            disabled={!plan || !dirty || saveMutation.isPending}
          >
            {saveMutation.isPending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Save className="size-4" />
            )}
            Save edits
          </Button>
          {plan && (
            <Button
              variant="ghost"
              onClick={async () => {
                const ok = await copyToClipboard(JSON.stringify(plan, null, 2));
                if (ok) toast.success("Plan copied");
                else toast.error("Copy failed — your browser blocked clipboard access");
              }}
            >
              <Copy className="size-4" /> Copy plan
            </Button>
          )}
          {dirty && (
            <span className="self-center text-xs font-medium text-accent-foreground">
              Unsaved changes
            </span>
          )}
        </div>
      </section>

      {!plan ? (
        <div className="card-surface mt-6 p-10 text-center">
          <h2 className="text-lg font-semibold">No production plan yet</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Pick a duration and aspect ratio, then build the plan. The Director uses your brief,
            persona and creative bible.
          </p>
        </div>
      ) : (
        <>
          <div className="mt-6 flex flex-wrap items-center gap-2">
            <Badge variant="secondary">
              {plan.durationSeconds}s · {plan.aspectRatio}
            </Badge>
            {plan.model && <Badge variant="outline">Model: {plan.model}</Badge>}
            <span className="text-xs text-muted-foreground">Regenerate one part:</span>
            {PLAN_PARTS.map((part) => (
              <Button
                key={part}
                size="sm"
                variant="outline"
                disabled={!textConfigured || regenerateMutation.isPending}
                onClick={() => {
                  setBusyPart(part);
                  regenerateMutation.mutate(part);
                }}
              >
                {busyPart === part ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <RefreshCw className="size-4" />
                )}
                {PLAN_PART_LABELS[part]}
              </Button>
            ))}
          </div>

          <section className="card-surface mt-6 space-y-5 p-6">
            <h2 className="text-lg font-semibold">Plan</h2>
            {TEXT_FIELDS.map((field) => (
              <TextAreaField
                key={String(field.key)}
                id={`plan-${String(field.key)}`}
                label={field.label}
                rows={field.rows ?? 3}
                value={String(plan[field.key] ?? "")}
                onChange={(value) => set(field.key, value)}
              />
            ))}
          </section>

          <section className="card-surface mt-6 p-6">
            <h2 className="text-lg font-semibold">Storyboard</h2>
            {plan.storyboard.length === 0 ? (
              <p className="mt-2 text-sm text-muted-foreground">No frames in this plan.</p>
            ) : (
              <div className="mt-4 space-y-4">
                {plan.storyboard.map((frame, index) => (
                  <div key={index} className="rounded-xl border border-border p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-semibold">Frame {index + 1}</p>
                      <Input
                        aria-label={`Frame ${index + 1} timecode`}
                        className="h-8 w-32"
                        value={frame.timecode}
                        onChange={(event) =>
                          set(
                            "storyboard",
                            plan.storyboard.map((f, i) =>
                              i === index ? { ...f, timecode: event.target.value } : f,
                            ),
                          )
                        }
                      />
                    </div>
                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                      {(
                        [
                          ["scene", "Scene"],
                          ["visual", "Visual"],
                          ["camera", "Camera"],
                          ["lighting", "Lighting"],
                          ["onScreenText", "On-screen text"],
                          ["voiceover", "Voiceover"],
                        ] as const
                      ).map(([key, label]) => (
                        <TextField
                          key={key}
                          id={`frame-${index}-${key}`}
                          label={label}
                          value={String(frame[key] ?? "")}
                          onChange={(value) =>
                            set(
                              "storyboard",
                              plan.storyboard.map((f, i) =>
                                i === index ? { ...f, [key]: value } : f,
                              ),
                            )
                          }
                        />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="card-surface mt-6 p-6">
            <h2 className="text-lg font-semibold">Shot list</h2>
            {plan.shotList.length === 0 ? (
              <p className="mt-2 text-sm text-muted-foreground">No shots in this plan.</p>
            ) : (
              <div className="mt-4 space-y-3">
                {plan.shotList.map((shot, index) => (
                  <div
                    key={index}
                    className="grid gap-3 rounded-xl border border-border p-4 sm:grid-cols-2"
                  >
                    {(
                      [
                        ["shot", "Shot"],
                        ["description", "Description"],
                        ["camera", "Camera"],
                        ["movement", "Movement"],
                        ["duration", "Duration"],
                      ] as const
                    ).map(([key, label]) => (
                      <TextField
                        key={key}
                        id={`shot-${index}-${key}`}
                        label={label}
                        value={String(shot[key] ?? "")}
                        onChange={(value) =>
                          set(
                            "shotList",
                            plan.shotList.map((s, i) => (i === index ? { ...s, [key]: value } : s)),
                          )
                        }
                      />
                    ))}
                  </div>
                ))}
              </div>
            )}
          </section>

          {plan.assetRequirements.length > 0 && (
            <section className="card-surface mt-6 p-6">
              <h2 className="text-lg font-semibold">Assets this plan needs</h2>
              <ul className="mt-3 space-y-2 text-sm">
                {plan.assetRequirements.map((asset, index) => (
                  <li key={index} className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline">{asset.kind}</Badge>
                    <span className="font-medium">{asset.title}</span>
                    <span className="text-muted-foreground">{asset.description}</span>
                    <Badge variant="secondary">{asset.aspectRatio}</Badge>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs text-muted-foreground">
                Generate the image assets in the Creative Studio. Video and audio need an external
                provider that isn't implemented in this build.
              </p>
            </section>
          )}
        </>
      )}

      <div className="mt-6">
        <PersonaEditor campaignId={id} />
      </div>

      {plan === null && serverPlan === null && (
        <p className="sr-only">{JSON.stringify(emptyPlan()).slice(0, 0)}</p>
      )}
    </>,
  );
}
