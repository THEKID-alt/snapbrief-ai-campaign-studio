import { AppShell } from "@/components/app/AppShell";
import { CampaignNav } from "@/components/campaign/CampaignNav";
import { PersonaEditor } from "@/components/campaign/PersonaEditor";
import { TextAreaField, TextField } from "@/components/campaign/fields";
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
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/hooks/useAuth";
import { getProviderStatus } from "@/lib/director.functions";
import { reconcileSavedDraft } from "@/lib/draft-save";
import {
  getLabState,
  regeneratePlanSection,
  runProductionPlan,
  suggestPlanFieldImprovement,
  saveProductionPlan,
} from "@/lib/lab.functions";
import {
  ASPECT_RATIOS,
  DURATIONS,
  PLAN_PARTS,
  PLAN_PART_LABELS,
  emptyPlan,
  type PlanPart,
  type PlanTextField,
  type ProductionPlan,
} from "@/lib/production-schema";
import { getProfile } from "@/lib/profile.functions";
import { copyToClipboard } from "@/lib/export";
import { cn } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useBlocker } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, Check, Copy, Loader2, RefreshCw, Save, Sparkles, Wand2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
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
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: DirectorPage,
});

const TEXT_FIELDS: Array<{ key: PlanTextField; label: string; rows?: number }> = [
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
  return <DirectorEditor key={id} id={id} />;
}

function DirectorEditor({ id }: { id: string }) {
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
  const [personaDirty, setPersonaDirty] = useState(false);

  const serverPlan = stateQuery.data?.plan ?? null;

  // Sync the draft from the server only when the owner has no unsaved edits
  // (draft still equals the last synced server plan). Refetches never clobber edits.
  const lastSynced = useRef<string | null>(null);
  useEffect(() => {
    if (!serverPlan) return;
    const serverJson = JSON.stringify(serverPlan);
    if (serverJson === lastSynced.current) return;
    setDraft((prev) => {
      const untouched = prev === null || JSON.stringify(prev) === lastSynced.current;
      lastSynced.current = serverJson;
      if (!untouched) return prev;
      setDuration(serverPlan.durationSeconds || 15);
      setAspect(serverPlan.aspectRatio || "16:9");
      return serverPlan;
    });
  }, [serverPlan]);

  const plan = draft;
  const dirty = Boolean(plan && serverPlan && JSON.stringify(plan) !== JSON.stringify(serverPlan));
  const hasAnyUnsaved = dirty || personaDirty;
  const navigationBlocker = useBlocker({
    shouldBlockFn: () => hasAnyUnsaved,
    enableBeforeUnload: () => hasAnyUnsaved,
    withResolver: true,
  });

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
    mutationFn: (submitted: ProductionPlan) => savePlan({ data: { id, plan: submitted } }),
    onSuccess: async (saved, submitted) => {
      lastSynced.current = JSON.stringify(saved);
      setDraft((prev) => reconcileSavedDraft(prev, submitted, saved));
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
            onClick={() => {
              if (dirty && !window.confirm("Rebuild the plan and discard unsaved plan edits?"))
                return;
              if (dirty) setDraft(serverPlan);
              generateMutation.mutate();
            }}
            disabled={
              !textConfigured ||
              generateMutation.isPending ||
              regenerateMutation.isPending ||
              saveMutation.isPending
            }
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
            onClick={() => {
              if (plan) saveMutation.mutate(plan);
            }}
            disabled={
              !plan ||
              !dirty ||
              saveMutation.isPending ||
              generateMutation.isPending ||
              regenerateMutation.isPending
            }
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
        <fieldset
          disabled={generateMutation.isPending || regenerateMutation.isPending}
          className="min-w-0"
        >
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
                disabled={
                  !textConfigured ||
                  regenerateMutation.isPending ||
                  generateMutation.isPending ||
                  saveMutation.isPending
                }
                onClick={() => {
                  if (
                    dirty &&
                    !window.confirm("Regenerate this part and discard unsaved plan edits?")
                  )
                    return;
                  if (dirty) setDraft(serverPlan);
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
              <PlanTextFieldEditor
                key={`${id}-${field.key}`}
                campaignId={id}
                field={field.key}
                label={field.label}
                rows={field.rows ?? 3}
                value={String(plan[field.key] ?? "")}
                onChange={(value) => set(field.key, value)}
                textConfigured={textConfigured}
                providerLoading={providerQuery.isLoading}
                instruction={instruction.trim()}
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
        </fieldset>
      )}

      <div className="mt-6">
        <PersonaEditor key={id} campaignId={id} onDirtyChange={setPersonaDirty} />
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
                ...(dirty ? ["Production plan"] : []),
                ...(personaDirty ? ["AI customer persona"] : []),
              ].join(" and ")}{" "}
              will be lost if you leave without saving.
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
                setDraft(serverPlan);
                setPersonaDirty(false);
                if (navigationBlocker.status === "blocked") navigationBlocker.proceed();
              }}
            >
              Discard & leave
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {plan === null && serverPlan === null && (
        <p className="sr-only">{JSON.stringify(emptyPlan()).slice(0, 0)}</p>
      )}
    </>,
  );
}

function PlanTextFieldEditor(props: {
  campaignId: string;
  field: PlanTextField;
  label: string;
  rows: number;
  value: string;
  onChange: (value: string) => void;
  textConfigured: boolean;
  providerLoading: boolean;
  instruction: string;
}) {
  const suggest = useServerFn(suggestPlanFieldImprovement);
  const [suggestion, setSuggestion] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () =>
      suggest({
        data: {
          id: props.campaignId,
          field: props.field,
          currentValue: props.value,
          ...(props.instruction ? { instruction: props.instruction } : {}),
        },
      }),
    onMutate: () => {
      setError(null);
      setSuggestion(null);
    },
    onSuccess: (result) => setSuggestion(result.suggestion),
    onError: (err: Error) => setError(err.message),
  });

  const disabled = !props.textConfigured || mutation.isPending || !props.value.trim();

  return (
    <div className="space-y-2">
      <TextAreaField
        id={`plan-${props.field}`}
        label={props.label}
        rows={props.rows}
        value={props.value}
        onChange={props.onChange}
      />
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={disabled}
          onClick={() => mutation.mutate()}
          aria-label={`Make ${props.label.toLowerCase()} better`}
        >
          {mutation.isPending ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Wand2 className="size-4" />
          )}
          {mutation.isPending ? "Improving…" : "Make it better"}
        </Button>
        {!props.providerLoading && !props.textConfigured && (
          <Badge variant="destructive">NOT CONFIGURED</Badge>
        )}
      </div>
      {error && (
        <p role="alert" className="text-xs font-medium text-destructive">
          Could not improve {props.label.toLowerCase()}: {error}
        </p>
      )}
      {suggestion !== null && (
        <div className="rounded-xl border border-primary/40 bg-secondary/40 p-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Suggested {props.label.toLowerCase()} (not applied yet)
          </p>
          <p className="mt-2 whitespace-pre-wrap text-sm">{suggestion}</p>
          <div className="mt-3 flex gap-2">
            <Button
              type="button"
              size="sm"
              onClick={() => {
                props.onChange(suggestion);
                setSuggestion(null);
                toast.success(`${props.label} updated — remember to save edits`);
              }}
            >
              <Check className="size-4" /> Apply
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setSuggestion(null)}>
              <X className="size-4" /> Discard
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
