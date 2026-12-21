import { AppShell } from "@/components/app/AppShell";
import { ABComparison } from "@/components/campaign/ABComparison";
import { CampaignNav } from "@/components/campaign/CampaignNav";
import { HookLab } from "@/components/campaign/HookLab";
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
import { copyToClipboard } from "@/lib/export";
import { clearSubmittedDraft } from "@/lib/draft-save";
import {
  createAssetFromVariation,
  getLabState,
  reworkVariationFn,
  runVariations,
  saveVariation,
  selectVariation,
} from "@/lib/lab.functions";
import {
  ASPECT_RATIOS,
  LEVERS,
  LEVER_LABELS,
  VARIATION_COUNT_MAX,
  VARIATION_COUNT_MIN,
  validateVariationEdit,
  type Lever,
  type Variation,
} from "@/lib/production-schema";
import { getProfile } from "@/lib/profile.functions";
import { cn } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useBlocker } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowLeft,
  CheckCircle2,
  Copy,
  Image as ImageIcon,
  Loader2,
  RefreshCw,
  Save,
  Sparkles,
  Wand2,
} from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/lab/$id")({
  head: () => ({
    meta: [
      { title: "Creative Lab — SnapBrief" },
      {
        name: "description",
        content:
          "Explore creative variations of your campaign: different hooks, visual directions, styles, CTAs, audiences and messages.",
      },
      { property: "og:title", content: "SnapBrief Creative Lab" },
      {
        property: "og:description",
        content: "Generate, compare and refine real creative variations of one campaign.",
      },
      { name: "robots", content: "noindex" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: LabPage,
});

const TEXT_KEYS: Array<[keyof Variation, string, number?]> = [
  ["hook", "Hook", 2],
  ["message", "Message", 2],
  ["visualDirection", "Visual direction", 3],
  ["style", "Style", 2],
  ["audience", "Audience", 2],
  ["cta", "CTA", 2],
  ["headline", "Headline", 2],
  ["primaryText", "Primary text", 4],
  ["imagePrompt", "Image prompt", 3],
];

function LabPage() {
  const { id } = Route.useParams();
  return <LabEditor key={id} id={id} />;
}

function LabEditor({ id }: { id: string }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const fetchState = useServerFn(getLabState);
  const fetchProfile = useServerFn(getProfile);
  const fetchProviders = useServerFn(getProviderStatus);
  const generate = useServerFn(runVariations);
  const rework = useServerFn(reworkVariationFn);
  const save = useServerFn(saveVariation);
  const select = useServerFn(selectVariation);
  const makeAsset = useServerFn(createAssetFromVariation);

  const stateQuery = useQuery({
    queryKey: ["lab", id],
    queryFn: () => fetchState({ data: { id } }),
  });
  const profileQuery = useQuery({ queryKey: ["profile"], queryFn: () => fetchProfile({}) });
  const providerQuery = useQuery({ queryKey: ["providers"], queryFn: () => fetchProviders({}) });

  const textProvider = (providerQuery.data ?? []).find((p) => p.id === "gemini");
  const imageProvider = (providerQuery.data ?? []).find((p) => p.id === "image");
  const textConfigured = Boolean(textProvider?.configured);
  const imageConfigured = Boolean(imageProvider?.configured);

  const [levers, setLevers] = useState<Lever[]>(["hook", "visualDirection", "cta"]);
  const [countInput, setCountInput] = useState("4");
  const [instruction, setInstruction] = useState("");
  const [aspect, setAspect] = useState<string>("1:1");
  const [drafts, setDrafts] = useState<Record<string, Variation>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [improveText, setImproveText] = useState<Record<string, string>>({});

  useEffect(() => {
    setDrafts({});
    setImproveText({});
  }, [id]);

  const parsedCount = Number(countInput);
  const countValid =
    countInput.trim() !== "" &&
    Number.isInteger(parsedCount) &&
    parsedCount >= VARIATION_COUNT_MIN &&
    parsedCount <= VARIATION_COUNT_MAX;
  const countError = countValid
    ? null
    : `Choose a whole number between ${VARIATION_COUNT_MIN} and ${VARIATION_COUNT_MAX} variations.`;

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["lab", id] });

  const variations = stateQuery.data?.variations ?? null;
  const items = variations?.items ?? [];
  const selectedId = stateQuery.data?.selectedVariationId ?? null;
  const dirtyVariationIds = items
    .filter(
      (item) =>
        drafts[item.id] !== undefined && JSON.stringify(drafts[item.id]) !== JSON.stringify(item),
    )
    .map((item) => item.id);
  const hasUnsavedVariations = dirtyVariationIds.length > 0;

  const navigationBlocker = useBlocker({
    shouldBlockFn: () => hasUnsavedVariations,
    enableBeforeUnload: () => hasUnsavedVariations,
    withResolver: true,
  });

  const generateMutation = useMutation({
    mutationFn: () =>
      generate({
        data: {
          id,
          levers,
          count: parsedCount,
          ...(instruction.trim() ? { instruction: instruction.trim() } : {}),
        },
      }),
    onSuccess: async () => {
      setDrafts({});
      await invalidate();
      toast.success("Variations generated");
    },
    onError: (error: Error) =>
      toast.error("Could not generate variations", { description: error.message }),
  });

  const reworkMutation = useMutation({
    mutationFn: (args: {
      variationId: string;
      mode: "regenerate" | "improve";
      instruction?: string;
    }) =>
      rework({
        data: {
          id,
          variationId: args.variationId,
          mode: args.mode,
          ...(args.instruction ? { instruction: args.instruction } : {}),
        },
      }),
    onSuccess: async (_data, args) => {
      setDrafts((prev) => {
        const next = { ...prev };
        delete next[args.variationId];
        return next;
      });
      await invalidate();
      toast.success(args.mode === "improve" ? "Variation improved" : "Variation regenerated");
    },
    onError: (error: Error) => toast.error("That did not work", { description: error.message }),
    onSettled: () => setBusyId(null),
  });

  const saveMutation = useMutation({
    mutationFn: (variation: Variation) => save({ data: { id, variation } }),
    onSuccess: async (_data, variation) => {
      setDrafts((prev) => {
        if (clearSubmittedDraft(prev[variation.id], variation) !== undefined) return prev;
        const next = { ...prev };
        delete next[variation.id];
        return next;
      });
      await invalidate();
      toast.success("Variation saved");
    },
    onError: (error: Error) => toast.error("Could not save", { description: error.message }),
  });

  const selectMutation = useMutation({
    mutationFn: (variationId: string) => select({ data: { id, variationId } }),
    onSuccess: async () => {
      await invalidate();
      await queryClient.invalidateQueries({ queryKey: ["campaign", id] });
      toast.success("Variation selected — creative bible updated");
    },
    onError: (error: Error) => toast.error("Could not select", { description: error.message }),
  });

  const assetMutation = useMutation({
    mutationFn: (variationId: string) =>
      makeAsset({ data: { id, variationId, aspectRatio: aspect } }),
    onSuccess: () => {
      toast.success("Image slot created in Creative Studio", {
        description: "Open Creative Studio to generate it.",
      });
    },
    onError: (error: Error) =>
      toast.error("Could not create the image", { description: error.message }),
  });

  const shell = (children: React.ReactNode) => (
    <AppShell email={user?.email ?? null} name={profileQuery.data?.full_name ?? null}>
      <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6">
        <Button asChild variant="ghost" size="sm" className="-ml-2">
          <Link to="/campaigns/$id" params={{ id }}>
            <ArrowLeft className="size-4" /> Campaign workspace
          </Link>
        </Button>
        <CampaignNav id={id} current="lab" />
        {children}
      </div>
    </AppShell>
  );

  if (stateQuery.isLoading) {
    return shell(
      <div className="mt-8 space-y-4">
        <Skeleton className="h-10 w-72 rounded-lg" />
        <Skeleton className="h-96 rounded-2xl" />
      </div>,
    );
  }

  if (stateQuery.isError) {
    return shell(
      <div className="card-surface mt-8 p-10 text-center">
        <h1 className="text-lg font-semibold">Creative Lab unavailable</h1>
        <p className="mt-2 text-sm text-muted-foreground">{(stateQuery.error as Error).message}</p>
      </div>,
    );
  }

  return shell(
    <>
      <header className="mt-6">
        <h1 className="text-3xl font-semibold tracking-tight">Creative Lab</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Explore genuinely different creative routes for {stateQuery.data?.name}. Every variation
          is saved to your campaign and can be edited, improved or turned into a real image.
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
        <div>
          <p className="text-sm font-medium">What should change between variations?</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {LEVERS.map((lever) => {
              const on = levers.includes(lever);
              return (
                <button
                  key={lever}
                  type="button"
                  aria-pressed={on}
                  onClick={() =>
                    setLevers((prev) => (on ? prev.filter((l) => l !== lever) : [...prev, lever]))
                  }
                  className={cn(
                    "rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors",
                    on
                      ? "border-primary bg-secondary text-secondary-foreground"
                      : "border-border text-muted-foreground hover:text-foreground",
                  )}
                >
                  {LEVER_LABELS[lever]}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <label htmlFor="variation-count" className="text-sm font-medium">
              How many variations
            </label>
            <Input
              id="variation-count"
              type="number"
              min={VARIATION_COUNT_MIN}
              max={VARIATION_COUNT_MAX}
              value={countInput}
              aria-invalid={!countValid}
              onChange={(event) => setCountInput(event.target.value)}
            />
            {countError ? (
              <p role="alert" className="text-xs text-destructive">
                {countError}
              </p>
            ) : (
              <p className="text-xs text-muted-foreground">
                Between 4 and 10. Four is the usual sweet spot.
              </p>
            )}
          </div>
          <div>
            <p className="text-sm font-medium">Image shape for new key visuals</p>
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
          id="variation-instruction"
          label="Direction for the AI (optional)"
          rows={2}
          value={instruction}
          onChange={setInstruction}
          placeholder="e.g. push one route much bolder than the others"
        />

        <Button
          onClick={() => {
            if (!countValid) {
              toast.error(countError ?? "Choose between 4 and 10 variations.");
              return;
            }
            if (
              hasUnsavedVariations &&
              !window.confirm("Replace variations and discard unsaved variation edits?")
            )
              return;
            generateMutation.mutate();
          }}
          disabled={
            !textConfigured ||
            !countValid ||
            generateMutation.isPending ||
            reworkMutation.isPending ||
            saveMutation.isPending
          }
        >
          {generateMutation.isPending ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Sparkles className="size-4" />
          )}
          Generate {countValid ? parsedCount : VARIATION_COUNT_MIN} variations
        </Button>
      </section>

      {variations && variations.recommendationWhy && (
        <div className="card-surface mt-6 p-5">
          <p className="text-sm font-semibold">AI hypothesis, not a prediction</p>
          <p className="mt-1 text-sm text-muted-foreground">{variations.recommendationWhy}</p>
        </div>
      )}

      {items.length === 0 ? (
        <div className="card-surface mt-6 p-10 text-center">
          <h2 className="text-lg font-semibold">No variations yet</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Pick the levers you want to vary, then generate. The Lab uses your brief, persona and
            creative bible.
          </p>
        </div>
      ) : (
        <fieldset
          disabled={generateMutation.isPending || reworkMutation.isPending}
          className="mt-6 min-w-0 space-y-4"
        >
          {items.map((item) => {
            const draft = drafts[item.id] ?? item;
            const dirty = JSON.stringify(draft) !== JSON.stringify(item);
            const editCheck = dirty ? validateVariationEdit(draft, items) : { ok: true as const };
            const isSelected = selectedId === item.id;
            const recommended = variations?.recommendedId === item.id;
            return (
              <section
                key={item.id}
                className={cn("card-surface p-6", isSelected && "border-primary/50")}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-semibold">{item.label || "Variation"}</h2>
                    <div className="mt-1 flex flex-wrap gap-2">
                      {isSelected && <Badge variant="secondary">Selected</Badge>}
                      {recommended && (
                        <Badge variant="outline">AI hypothesis: strongest route</Badge>
                      )}
                      {dirty && <Badge variant="outline">Unsaved changes</Badge>}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant={isSelected ? "secondary" : "default"}
                      onClick={() => {
                        if (dirty) {
                          toast.error("Save your variation edits before selecting this route.");
                          return;
                        }
                        selectMutation.mutate(isSelected ? "" : item.id);
                      }}
                      disabled={selectMutation.isPending}
                    >
                      <CheckCircle2 className="size-4" />
                      {isSelected ? "Unselect" : "Use this route"}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={
                        !textConfigured ||
                        reworkMutation.isPending ||
                        generateMutation.isPending ||
                        saveMutation.isPending
                      }
                      onClick={() => {
                        if (
                          dirty &&
                          !window.confirm("Replace this variation and discard its unsaved edits?")
                        )
                          return;
                        setBusyId(item.id);
                        reworkMutation.mutate({ variationId: item.id, mode: "regenerate" });
                      }}
                    >
                      {busyId === item.id && reworkMutation.isPending ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : (
                        <RefreshCw className="size-4" />
                      )}
                      Regenerate
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={async () => {
                        const ok = await copyToClipboard(
                          [draft.label, draft.hook, draft.headline, draft.primaryText, draft.cta]
                            .filter(Boolean)
                            .join("\n\n"),
                        );
                        if (ok) toast.success("Variation copied");
                        else toast.error("Copy failed — your browser blocked clipboard access");
                      }}
                    >
                      <Copy className="size-4" /> Copy
                    </Button>
                  </div>
                </div>

                {item.recommendationNote && (
                  <p className="mt-3 text-sm text-muted-foreground">{item.recommendationNote}</p>
                )}

                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <TextField
                    id={`var-${item.id}-label`}
                    label="Label"
                    value={draft.label}
                    onChange={(value) =>
                      setDrafts((prev) => ({ ...prev, [item.id]: { ...draft, label: value } }))
                    }
                  />
                  {TEXT_KEYS.map(([key, label, rows]) => (
                    <TextAreaField
                      key={String(key)}
                      id={`var-${item.id}-${String(key)}`}
                      label={label}
                      rows={rows ?? 2}
                      value={String(draft[key] ?? "")}
                      onChange={(value) =>
                        setDrafts((prev) => ({ ...prev, [item.id]: { ...draft, [key]: value } }))
                      }
                    />
                  ))}
                </div>

                <div className="mt-4 flex flex-wrap items-end gap-2">
                  <Button
                    size="sm"
                    onClick={() => {
                      if (!editCheck.ok) {
                        toast.error(editCheck.error);
                        return;
                      }
                      saveMutation.mutate(draft);
                    }}
                    disabled={
                      !dirty ||
                      !editCheck.ok ||
                      saveMutation.isPending ||
                      generateMutation.isPending ||
                      reworkMutation.isPending
                    }
                  >
                    {saveMutation.isPending ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <Save className="size-4" />
                    )}
                    Save edits
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      if (dirty) {
                        toast.error("Save your variation edits before creating a key visual.");
                        return;
                      }
                      assetMutation.mutate(item.id);
                    }}
                    disabled={!imageConfigured || assetMutation.isPending}
                  >
                    {assetMutation.isPending ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <ImageIcon className="size-4" />
                    )}
                    Create key visual ({aspect})
                  </Button>
                  {!imageConfigured && (
                    <span className="text-xs font-medium text-destructive">
                      NOT CONFIGURED — image generation needs{" "}
                      {imageProvider?.requiredSecrets?.join(" or ") ?? "LOVABLE_API_KEY"}.
                    </span>
                  )}
                </div>
                {!editCheck.ok && (
                  <p role="alert" className="mt-2 text-xs text-destructive">
                    {editCheck.error}
                  </p>
                )}

                <div className="mt-4 rounded-xl border border-border p-4">
                  <p className="text-sm font-medium">Make it better</p>
                  <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                    <Input
                      aria-label={`Improvement instruction for ${item.label || "variation"}`}
                      placeholder="e.g. make the hook shorter and more surprising"
                      value={improveText[item.id] ?? ""}
                      onChange={(event) =>
                        setImproveText((prev) => ({ ...prev, [item.id]: event.target.value }))
                      }
                    />
                    <Button
                      variant="outline"
                      disabled={
                        !textConfigured ||
                        reworkMutation.isPending ||
                        generateMutation.isPending ||
                        saveMutation.isPending ||
                        !(improveText[item.id] ?? "").trim()
                      }
                      onClick={() => {
                        if (
                          dirty &&
                          !window.confirm("Replace this variation and discard its unsaved edits?")
                        )
                          return;
                        setBusyId(item.id);
                        reworkMutation.mutate({
                          variationId: item.id,
                          mode: "improve",
                          instruction: (improveText[item.id] ?? "").trim(),
                        });
                      }}
                    >
                      <Wand2 className="size-4" /> Improve
                    </Button>
                  </div>
                </div>
              </section>
            );
          })}
        </fieldset>
      )}

      <div className="mt-6">
        <HookLab
          campaignId={id}
          variations={items}
          selectedVariationId={selectedId}
          hasPlan={Boolean(stateQuery.data?.plan)}
          textConfigured={textConfigured}
        />
      </div>

      <div className="mt-6">
        <ABComparison campaignId={id} variations={items} />
      </div>

      <AlertDialog
        open={navigationBlocker.status === "blocked"}
        onOpenChange={(open) => {
          if (!open && navigationBlocker.status === "blocked") navigationBlocker.reset();
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>You have unsaved variation edits</AlertDialogTitle>
            <AlertDialogDescription>
              Unsaved changes in {dirtyVariationIds.length} variation
              {dirtyVariationIds.length === 1 ? "" : "s"} will be lost if you leave without saving.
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
                if (navigationBlocker.status === "blocked") navigationBlocker.proceed();
              }}
            >
              Discard & leave
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>,
  );
}
