import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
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
      <h2 className="text-xl font-semibold">A/B comparison</h2>
      {variations.length < 2 ? (
        <p className="text-sm text-muted-foreground">No pair of variations available.</p>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            {(["left", "right"] as const).map((side) => (
              <div key={side} className="space-y-3">
                <label className="text-sm font-medium" htmlFor={`compare-${side}`}>
                  {side === "left" ? "Variation A" : "Variation B"}
                </label>
                <select
                  id={`compare-${side}`}
                  className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                  value={side === "left" ? leftId : rightId}
                  onChange={(e) => (side === "left" ? setLeft : setRight)(e.target.value)}
                >
                  <option value="">Choose variation</option>
                  {variations.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.label}
                    </option>
                  ))}
                </select>
                {(side === "left" ? left : right) && (
                  <div className="space-y-2 break-words text-sm">
                    <p className="font-semibold">{(side === "left" ? left : right)?.headline}</p>
                    <p>{(side === "left" ? left : right)?.hook}</p>
                    <p className="whitespace-pre-wrap">
                      {(side === "left" ? left : right)?.primaryText}
                    </p>
                    <p>{(side === "left" ? left : right)?.cta}</p>
                  </div>
                )}
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            {(["undecided", "left", "right"] as const).map((v) => (
              <Button
                key={v}
                variant={winner === v ? "secondary" : "outline"}
                aria-pressed={winner === v}
                onClick={() => setWinner(v)}
              >
                {v === "undecided" ? "Undecided" : v === "left" ? "Prefer A" : "Prefer B"}
              </Button>
            ))}
          </div>
          <Textarea
            aria-label="Comparison notes"
            maxLength={2000}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Your comparison notes"
          />
          <Button
            onClick={() => mutation.mutate()}
            disabled={!left || !right || leftId === rightId || mutation.isPending}
          >
            Save comparison
          </Button>
        </>
      )}
      {query.isError && (
        <p role="alert" className="text-sm text-destructive">
          Saved comparisons could not load.
        </p>
      )}
      {query.data?.map((c) => (
        <div
          key={c.id}
          className="flex items-start justify-between gap-3 border-t border-border py-3 text-sm"
        >
          <div>
            <p className="font-medium">
              {c.leftLabel} / {c.rightLabel} ·{" "}
              {c.winner === "undecided"
                ? "Undecided"
                : c.winner === "left"
                  ? "Preferred: A"
                  : "Preferred: B"}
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
