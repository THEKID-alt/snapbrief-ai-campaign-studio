import { ListEditor } from "@/components/campaign/ListEditor";
import { TextAreaField, TextField } from "@/components/campaign/fields";
import { Button } from "@/components/ui/button";
import { getBusinessTwin } from "@/lib/business-twin.functions";
import { fillCreativeBibleFromBrand } from "@/lib/creative-bible-fill";
import { getCampaign } from "@/lib/campaigns.functions";
import { saveCreativeBible } from "@/lib/director.functions";
import { clearSubmittedDraft } from "@/lib/draft-save";
import { creativeBibleSchema, type CreativeBible } from "@/lib/intelligence-schema";
import { getBrandKit } from "@/lib/profile.functions";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { BookOpen, Loader2, RotateCcw, Save, Wand2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

/**
 * Campaign-level Creative Bible: the consistency contract every later
 * generation reads (already threaded through the generator's extraContext).
 */
export function CreativeBibleEditor({
  campaignId,
  creativeBible,
  onDirtyChange,
}: {
  campaignId: string;
  creativeBible: unknown;
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const save = useServerFn(saveCreativeBible);

  const initial = useMemo<CreativeBible>(() => {
    const parsed = creativeBibleSchema.safeParse(creativeBible ?? {});
    return parsed.success ? parsed.data : creativeBibleSchema.parse({});
  }, [creativeBible]);

  const [draft, setDraft] = useState<CreativeBible | null>(null);
  const form = draft ?? initial;
  const dirty = draft !== null && JSON.stringify(draft) !== JSON.stringify(initial);
  const set = <K extends keyof CreativeBible>(key: K, value: CreativeBible[K]) =>
    setDraft((prev) => ({ ...(prev ?? initial), [key]: value }));

  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);

  const mutation = useMutation({
    mutationFn: (submitted: CreativeBible) => save({ data: { id: campaignId, creativeBible: submitted } }),
    onSuccess: async (_saved, submitted) => {
      setDraft((prev) => clearSubmittedDraft(prev ?? undefined, submitted) ?? null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["campaign", campaignId] }),
        queryClient.invalidateQueries({ queryKey: ["campaigns"] }),
      ]);
      toast.success("Creative Bible saved");
    },
    onError: (error: Error) => toast.error("Could not save", { description: error.message }),
  });

  const [filling, setFilling] = useState(false);
  const [fillSummary, setFillSummary] = useState<{ filled: string[]; skipped: string[] } | null>(
    null,
  );

  /**
   * Fills only EMPTY fields from saved brand details (Business Twin + Brand
   * Kit). No AI call and nothing invented; sources whose brand differs from
   * this campaign's are skipped with a reason. Nothing is saved until Save.
   */
  const fillFromBrandDetails = async () => {
    if (filling) return;
    setFilling(true);
    try {
      const [campaignResult, brandKit, twinResult] = await Promise.all([
        getCampaign({ data: { id: campaignId } }),
        getBrandKit(),
        getBusinessTwin(),
      ]);
      const product = campaignResult.campaign.product as Record<string, unknown> | null;
      const campaignBrand =
        typeof product?.["brandName"] === "string" ? product["brandName"] : null;

      const result = fillCreativeBibleFromBrand({
        bible: form,
        brandKit,
        twin: twinResult.twin,
        campaignBrand,
      });
      setFillSummary({ filled: result.filledFields, skipped: result.skippedSources });

      if (result.filledFields.length > 0) {
        setDraft(result.bible);
        toast.success(
          `Filled ${result.filledFields.length} empty field${result.filledFields.length === 1 ? "" : "s"}`,
          { description: "Nothing is saved until you click Save." },
        );
      } else {
        toast.info("Nothing to fill", {
          description:
            result.skippedSources[0] ??
            "Every eligible field already has a value, or no saved brand details match this campaign.",
        });
      }
    } catch (error) {
      toast.error("Could not read your saved brand details", {
        description: error instanceof Error ? error.message : String(error),
      });
    } finally {
      setFilling(false);
    }
  };

  return (
    <section className="card-surface p-5" aria-labelledby="creative-bible-heading">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="creative-bible-heading" className="flex items-center gap-2 text-sm font-semibold">
            <BookOpen className="size-4 text-primary" /> Creative Bible
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Every future generation for this campaign reads these rules, so copy and visuals stay
            consistent.
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => void fillFromBrandDetails()}
            disabled={filling}
          >
            {filling ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Wand2 className="size-4" />
            )}
            Fill from my brand details
          </Button>
          <Button size="sm" variant="outline" onClick={() => setDraft(null)} disabled={!dirty}>
            <RotateCcw className="size-4" /> Reset
          </Button>
          <Button
            size="sm"
            onClick={() => mutation.mutate(form)}
            disabled={!dirty || mutation.isPending}
          >
            {mutation.isPending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Save className="size-4" />
            )}
            Save
          </Button>
        </div>
      </div>

      {fillSummary && (
        <div className="mt-3 space-y-1 rounded-lg border border-border bg-secondary/50 p-3 text-xs text-muted-foreground">
          {fillSummary.filled.length > 0 && (
            <p>
              Filled from saved brand details: {fillSummary.filled.join(", ")}. Review the values
              below — nothing is saved until you click Save.
            </p>
          )}
          {fillSummary.skipped.map((reason) => (
            <p key={reason}>{reason}</p>
          ))}
          {fillSummary.filled.length === 0 && fillSummary.skipped.length === 0 && (
            <p>
              Nothing to fill — every eligible field already has a value, or no saved brand
              details match this campaign.
            </p>
          )}
          <p>
            Photography style and core message have no saved brand source, so they stay empty
            until you write them.
          </p>
        </div>
      )}

      {mutation.isError && (
        <p className="mt-3 text-sm text-destructive">{(mutation.error as Error).message}</p>
      )}

      <div className="mt-5 grid gap-5 md:grid-cols-2">
        <TextAreaField
          label="Product identity"
          id="cb-product"
          rows={3}
          value={form.productIdentity}
          onChange={(value) => set("productIdentity", value)}
          hint="What the product actually is and how it must always be described."
        />
        <TextAreaField
          label="Brand identity"
          id="cb-brand"
          rows={3}
          value={form.brandIdentity}
          onChange={(value) => set("brandIdentity", value)}
          hint="Personality and positioning the brand must hold in every asset."
        />
        <TextAreaField
          label="Visual style"
          id="cb-visual"
          rows={3}
          value={form.visualStyle}
          onChange={(value) => set("visualStyle", value)}
        />
        <TextAreaField
          label="Photography style"
          id="cb-photo"
          rows={3}
          value={form.photographyStyle}
          onChange={(value) => set("photographyStyle", value)}
          hint="Lighting, framing, composition and mood for generated images."
        />
        <TextField
          label="Colour direction"
          id="cb-colors"
          value={form.colorDirection}
          onChange={(value) => set("colorDirection", value)}
          placeholder="Deep ink, warm amber accent, off-white"
        />
        <TextField
          label="Typography preference"
          id="cb-type"
          value={form.typographyPreference}
          onChange={(value) => set("typographyPreference", value)}
          placeholder="Modern geometric sans, tight tracking"
        />
        <TextField
          label="Tone"
          id="cb-tone"
          value={form.tone}
          onChange={(value) => set("tone", value)}
        />
        <TextField
          label="Call to action"
          id="cb-cta"
          value={form.cta}
          onChange={(value) => set("cta", value)}
        />
        <TextAreaField
          label="Core message"
          id="cb-core"
          rows={3}
          value={form.coreMessage}
          onChange={(value) => set("coreMessage", value)}
          className="md:col-span-2"
        />
        <ListEditor
          label="Words to use"
          id="cb-words-use"
          value={form.wordsToUse}
          onChange={(next) => set("wordsToUse", next)}
        />
        <ListEditor
          label="Words to avoid"
          id="cb-words-avoid"
          value={form.wordsToAvoid}
          onChange={(next) => set("wordsToAvoid", next)}
        />
      </div>

      {dirty && <p className="mt-4 text-xs font-medium text-accent-foreground">Unsaved changes</p>}
    </section>
  );
}
