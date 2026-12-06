import { ListEditor } from "@/components/campaign/ListEditor";
import { TextAreaField, TextField } from "@/components/campaign/fields";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  generatePersona,
  getPlatformState,
  resetPersona,
  savePersona,
} from "@/lib/platform.functions";
import { getProviderStatus } from "@/lib/director.functions";
import { reconcileSavedDraft } from "@/lib/draft-save";
import type { Persona } from "@/lib/intelligence-schema";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, RotateCcw, Save, Sparkles, UserRound } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

const LIST_FIELDS: Array<[keyof Persona, string]> = [
  ["goals", "Goals"],
  ["problems", "Problems"],
  ["motivations", "Motivations"],
  ["buyingTriggers", "Buying triggers"],
  ["objections", "Objections"],
  ["desiredOutcomes", "Desired outcomes"],
  ["whereTheySpendTime", "Where they spend time"],
];

/** Editable AI customer persona — owner edits take precedence over AI output. */
export function PersonaEditor({
  campaignId,
  onDirtyChange,
}: {
  campaignId: string;
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const fetchState = useServerFn(getPlatformState);
  const generate = useServerFn(generatePersona);
  const save = useServerFn(savePersona);
  const reset = useServerFn(resetPersona);
  const providers = useServerFn(getProviderStatus);
  const providerQuery = useQuery({ queryKey: ["providers"], queryFn: () => providers({}) });
  const configured = providerQuery.data?.some((p) => p.id === "gemini" && p.configured) ?? false;

  const stateQuery = useQuery({
    queryKey: ["platform-state", campaignId],
    queryFn: () => fetchState({ data: { id: campaignId } }),
  });

  const [draft, setDraft] = useState<Persona | null>(null);
  const server = (stateQuery.data?.persona ?? null) as Persona | null;

  const lastSynced = useRef<string | null>(null);
  useEffect(() => {
    const next = JSON.stringify(server);
    if (next === lastSynced.current) return;
    setDraft((prev) => {
      const untouched = prev === null || JSON.stringify(prev) === lastSynced.current;
      lastSynced.current = next;
      return untouched ? server : prev;
    });
  }, [server]);
  const dirty = JSON.stringify(draft) !== JSON.stringify(server);

  useEffect(() => {
    onDirtyChange?.(dirty);
    return () => onDirtyChange?.(false);
  }, [dirty, onDirtyChange]);

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ["platform-state", campaignId] });

  const generateMutation = useMutation({
    mutationFn: () => generate({ data: { id: campaignId, keepEdits: true } }),
    onSuccess: async () => {
      await invalidate();
      toast.success("Persona generated");
    },
    onError: (error: Error) =>
      toast.error("Could not generate the persona", { description: error.message }),
  });

  const saveMutation = useMutation({
    mutationFn: (persona: Persona) => save({ data: { id: campaignId, persona } }),
    onSuccess: async (saved, submitted) => {
      lastSynced.current = JSON.stringify(saved);
      setDraft((prev) => reconcileSavedDraft(prev, submitted, saved));
      await invalidate();
      toast.success("Persona saved");
    },
    onError: (error: Error) => toast.error("Could not save", { description: error.message }),
  });

  const resetMutation = useMutation({
    mutationFn: () => reset({ data: { id: campaignId } }),
    onSuccess: async (restored) => {
      lastSynced.current = JSON.stringify(restored);
      setDraft(restored);
      await invalidate();
      toast.success("Restored the AI-generated persona");
    },
    onError: (error: Error) => toast.error("Could not restore", { description: error.message }),
  });

  const edited = Boolean(stateQuery.data?.personaEditedAt);
  const set = (key: keyof Persona, value: unknown) =>
    setDraft((prev) => (prev ? ({ ...prev, [key]: value } as Persona) : prev));

  return (
    <section className="card-surface p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <UserRound className="size-5 text-primary" /> AI customer persona
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            The persona feeds every strategy, copy and creative generation for this campaign.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {draft && (
            <Badge variant={edited ? "secondary" : "outline"}>
              {edited ? "Owner-edited" : "AI-generated"}
            </Badge>
          )}
          {dirty && <Badge variant="outline">Unsaved changes</Badge>}
          <Button
            size="sm"
            onClick={() => {
              if (dirty) {
                toast.error("Save your persona edits before regenerating.");
                return;
              }
              generateMutation.mutate();
            }}
            disabled={
              !configured ||
              stateQuery.isPending ||
              stateQuery.isError ||
              generateMutation.isPending ||
              resetMutation.isPending ||
              saveMutation.isPending
            }
          >
            {generateMutation.isPending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Sparkles className="size-4" />
            )}
            {draft ? "Regenerate" : "Generate persona"}
          </Button>
          {stateQuery.data?.personaAi && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                if (window.confirm("Restore the generated persona and discard your persona edits?"))
                  resetMutation.mutate();
              }}
              disabled={
                resetMutation.isPending ||
                generateMutation.isPending ||
                saveMutation.isPending ||
                (!edited && !dirty)
              }
            >
              {resetMutation.isPending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <RotateCcw className="size-4" />
              )}
              Reset to generated
            </Button>
          )}
        </div>
      </div>

      {!providerQuery.isPending && !configured && (
        <p className="mt-3 text-sm text-destructive">
          NOT CONFIGURED — persona generation unavailable.
        </p>
      )}
      {stateQuery.isError ? (
        <div role="alert" className="mt-4 text-sm text-destructive">
          {stateQuery.error.message}
          <Button variant="outline" onClick={() => stateQuery.refetch()}>
            Try again
          </Button>
        </div>
      ) : stateQuery.isLoading ? (
        <p className="mt-4 text-sm text-muted-foreground">Loading persona…</p>
      ) : !draft ? (
        <p className="mt-4 text-sm text-muted-foreground">
          No persona yet. Generate one from your product, objective and audience.
        </p>
      ) : (
        <fieldset disabled={generateMutation.isPending || resetMutation.isPending} className="mt-5 min-w-0 space-y-4">
          <TextField
            id="persona-name"
            label="Name"
            value={draft.name}
            onChange={(v) => set("name", v)}
          />
          <TextAreaField
            id="persona-demographics"
            label="Demographics"
            rows={2}
            value={draft.demographics}
            onChange={(v) => set("demographics", v)}
          />
          <TextAreaField
            id="persona-lifestyle"
            label="Lifestyle"
            rows={3}
            value={draft.lifestyle}
            onChange={(v) => set("lifestyle", v)}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            {LIST_FIELDS.map(([key, label]) => (
              <ListEditor
                key={String(key)}
                id={`persona-${String(key)}`}
                label={label}
                value={(draft[key] as string[]) ?? []}
                onChange={(items) => set(key, items)}
              />
            ))}
          </div>
          <Button
            onClick={() => {
              if (draft) saveMutation.mutate(draft);
            }}
            disabled={
              !dirty ||
              saveMutation.isPending ||
              generateMutation.isPending ||
              resetMutation.isPending
            }
          >
            {saveMutation.isPending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Save className="size-4" />
            )}
            Save persona
          </Button>
        </fieldset>
      )}
    </section>
  );
}
