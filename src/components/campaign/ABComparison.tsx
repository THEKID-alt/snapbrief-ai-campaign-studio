import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { comparisonInputSchema } from "@/lib/comparison";
import { deleteComparison, listComparisons, saveComparison } from "@/lib/platform.functions";
import type { Variation } from "@/lib/production-schema";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";

export function ABComparison({
  campaignId,
  variations,
}: {
  campaignId: string;
  variations: Variation[];
}) {
  const fetch = useServerFn(listComparisons);
  const save = useServerFn(saveComparison);
  const client = useQueryClient();
  const [leftId, setLeft] = useState("");
  const [rightId, setRight] = useState("");
  const [thirdId, setThird] = useState("");
  const [notes, setNotes] = useState("");
  const [winner, setWinner] = useState<"left" | "right" | "third" | "undecided">("undecided");
  const query = useQuery({
    queryKey: ["comparisons", campaignId],
    queryFn: () => fetch({ data: { id: campaignId } }),
  });
  const left = variations.find((v) => v.id === leftId);
  const right = variations.find((v) => v.id === rightId);
  const third = variations.find((v) => v.id === thirdId);
  const validation = comparisonInputSchema.safeParse({
    id: campaignId,
    leftId,
    rightId,
    thirdId,
    winner,
    notes,
  });
  const canSave = validation.success && Boolean(left && right) && (!thirdId || Boolean(third));
  const sides = [
    { key: "left", label: "Variation A", id: leftId, item: left, select: setLeft },
    { key: "right", label: "Variation B", id: rightId, item: right, select: setRight },
    { key: "third", label: "Variation C (optional)", id: thirdId, item: third, select: setThird },
  ] as const;
  const mutation = useMutation({
    mutationFn: () =>
      save({
        data: {
          id: campaignId,
          kind: "variation",
          leftId,
          rightId,
          thirdId,
          leftLabel: left?.label ?? "",
          rightLabel: right?.label ?? "",
          thirdLabel: third?.label ?? "",
          winner,
          notes,
        },
      }),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ["comparisons", campaignId] });
      toast.success("Comparison saved");
    },
    onError: (error: Error) =>
      toast.error("Could not save comparison", { description: error.message }),
  });
  const remove = useServerFn(deleteComparison);
  const removal = useMutation({
    mutationFn: (comparisonId: string) => remove({ data: { id: campaignId, comparisonId } }),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ["comparisons", campaignId] });
      toast.success("Comparison deleted");
    },
    onError: (error: Error) =>
      toast.error("Could not delete comparison", { description: error.message }),
  });
  return (
    <section className="mt-8 space-y-4 border-t border-border pt-6">
      <h2 className="text-xl font-semibold">A/B/C comparison</h2>
      <p className="text-sm text-muted-foreground">
        Preference is a creative hypothesis, not a measured result. No performance is measured in
        this comparison.
      </p>
      {variations.length < 2 ? (
        <p className="text-sm text-muted-foreground">No pair of variations available.</p>
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-3">
            {sides.map((side) => (
              <div key={side.key} className="min-w-0 space-y-3">
                <label className="text-sm font-medium" htmlFor={`compare-${side.key}`}>
                  {side.label}
                </label>
                <select
                  id={`compare-${side.key}`}
                  className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                  value={side.id}
                  disabled={mutation.isPending}
                  onChange={(e) => {
                    side.select(e.target.value);
                    if (!e.target.value && winner === side.key) setWinner("undecided");
                  }}
                >
                  <option value="">
                    {side.key === "third" ? "None — A/B only" : "Choose variation"}
                  </option>
                  {variations.map((v) => (
                    <option
                      key={v.id}
                      value={v.id}
                      disabled={sides.some((other) => other.key !== side.key && other.id === v.id)}
                    >
                      {v.label}
                    </option>
                  ))}
                </select>
                {side.item && (
                  <div className="space-y-2 break-words text-sm">
                    <p className="font-semibold">{side.item.headline}</p>
                    <p>{side.item.hook}</p>
                    <p className="whitespace-pre-wrap">{side.item.primaryText}</p>
                    <p>{side.item.cta}</p>
                  </div>
                )}
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            {(["undecided", "left", "right", "third"] as const).map((v) => (
              <Button
                key={v}
                variant={winner === v ? "secondary" : "outline"}
                aria-pressed={winner === v}
                disabled={
                  mutation.isPending ||
                  (v !== "undecided" && !sides.find((side) => side.key === v)?.item)
                }
                onClick={() => setWinner(v)}
              >
                {v === "undecided"
                  ? "Undecided"
                  : v === "left"
                    ? "Prefer A"
                    : v === "right"
                      ? "Prefer B"
                      : "Prefer C"}
              </Button>
            ))}
          </div>
          <Textarea
            aria-label="Comparison notes"
            maxLength={2000}
            value={notes}
            disabled={mutation.isPending}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Your comparison notes"
          />
          <Button
            onClick={() => mutation.mutate()}
            disabled={!canSave || mutation.isPending || query.isError || query.isPending}
          >
            {mutation.isPending ? "Saving…" : "Save comparison"}
          </Button>
          {leftId && rightId && !validation.success && (
            <p role="alert" className="text-sm text-destructive">
              {validation.error.issues[0]?.message}
            </p>
          )}
          {mutation.isError && (
            <p role="alert" className="text-sm text-destructive">
              {mutation.error.message}
            </p>
          )}
        </>
      )}
      {query.isError && (
        <div role="alert" className="text-sm text-destructive">
          Saved comparisons could not load.
          <Button variant="ghost" size="sm" onClick={() => query.refetch()}>
            Retry
          </Button>
        </div>
      )}
      {query.data?.map((c) => (
        <div
          key={c.id}
          className="flex items-start justify-between gap-3 border-t border-border py-3 text-sm"
        >
          <div className="min-w-0 break-words">
            <p className="font-medium">
              {c.leftLabel || "Variation A"} / {c.rightLabel || "Variation B"}
              {c.thirdId ? ` / ${c.thirdLabel || "Variation C"}` : ""} ·{" "}
              {c.winner === "undecided"
                ? "Undecided"
                : c.winner === "left"
                  ? "Preferred: A"
                  : c.winner === "right"
                    ? "Preferred: B"
                    : c.thirdId
                      ? "Preferred: C"
                      : "Undecided"}
            </p>
            <p className="whitespace-pre-wrap break-words text-muted-foreground">{c.notes}</p>
          </div>
          <Button
            size="sm"
            variant="ghost"
            disabled={removal.isPending}
            onClick={() => window.confirm("Delete this comparison?") && removal.mutate(c.id)}
          >
            Delete
          </Button>
        </div>
      ))}
    </section>
  );
}
