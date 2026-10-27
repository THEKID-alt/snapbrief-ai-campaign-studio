import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { SECTION_LABELS, SECTION_TYPES, type SectionType } from "@/lib/campaign-schema";
import { runCampaignReview } from "@/lib/director.functions";
import type { CampaignReview as CampaignReviewDoc } from "@/lib/intelligence-schema";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ClipboardCheck, Loader2, RefreshCw, ThumbsDown, ThumbsUp } from "lucide-react";
import { toast } from "sonner";

type Props = {
  campaignId: string;
  review: CampaignReviewDoc | null;
  onSection: (section: SectionType) => void;
  onAsk: () => void;
};

const PRIORITY_TONE: Record<string, string> = {
  high: "bg-destructive/10 text-destructive border-destructive/30",
  medium: "bg-accent/15 text-accent-foreground border-accent/30",
  low: "bg-secondary text-muted-foreground border-border",
};

/** Campaign Review — renders only what the review model actually returned. */
export function CampaignReview({ campaignId, review, onSection, onAsk }: Props) {
  const queryClient = useQueryClient();
  const run = useServerFn(runCampaignReview);

  const mutation = useMutation({
    mutationFn: () => run({ data: { id: campaignId } }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["campaign", campaignId] });
      await queryClient.invalidateQueries({ queryKey: ["next-steps", campaignId] });
      toast.success("Campaign review complete");
    },
    onError: (error: Error) => toast.error("Review failed", { description: error.message }),
  });

  return (
    <section className="card-surface p-5" aria-labelledby="campaign-review-heading">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="campaign-review-heading" className="flex items-center gap-2 text-sm font-semibold">
          <ClipboardCheck className="size-4 text-primary" /> Campaign review
        </h2>
        <Button
          size="sm"
          variant="outline"
          onClick={() => mutation.mutate()}
          disabled={mutation.isPending}
        >
          {mutation.isPending ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <RefreshCw className="size-4" />
          )}
          {review ? "Rerun review" : "Run review"}
        </Button>
      </div>

      {mutation.isError && (
        <p className="mt-3 text-sm text-destructive">{(mutation.error as Error).message}</p>
      )}

      {mutation.isPending && !review ? (
        <div className="mt-4 space-y-2">
          <Skeleton className="h-16 rounded-lg" />
          <Skeleton className="h-24 rounded-lg" />
        </div>
      ) : !review ? (
        <p className="mt-3 text-sm text-muted-foreground">
          SnapBrief hasn't reviewed this campaign yet. The review reads your real brief, sections
          and assets — it never estimates performance or invents analytics.
        </p>
      ) : (
        <div className="mt-4 space-y-5">
          <div className="flex items-start gap-4 rounded-xl border border-border bg-card p-4">
            <div className="flex size-16 shrink-0 flex-col items-center justify-center rounded-xl bg-secondary">
              <span className="text-xl font-semibold">{Math.round(review.score)}</span>
              <span className="text-[10px] uppercase tracking-wide text-muted-foreground">
                / 100
              </span>
            </div>
            <p className="text-sm text-muted-foreground">{review.summary}</p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <ReviewList
              title="Strengths"
              icon={<ThumbsUp className="size-4 text-primary" />}
              items={review.strengths}
            />
            <ReviewList
              title="Weaknesses"
              icon={<ThumbsDown className="size-4 text-destructive" />}
              items={review.weaknesses}
            />
          </div>

          {review.recommendations.length > 0 && (
            <div>
              <h3 className="text-sm font-semibold">Recommendations</h3>
              <ul className="mt-2 space-y-3">
                {review.recommendations.map((rec) => {
                  const section = SECTION_TYPES.find((type) => type === rec.target);
                  return (
                    <li
                      key={`${rec.title}-${rec.target}`}
                      className="rounded-xl border border-border bg-card p-4"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold">{rec.title}</span>
                        <Badge
                          variant="outline"
                          className={PRIORITY_TONE[rec.priority] ?? PRIORITY_TONE["low"]}
                        >
                          {rec.priority}
                        </Badge>
                      </div>
                      {rec.detail && (
                        <p className="mt-1 text-xs text-muted-foreground">{rec.detail}</p>
                      )}
                      <div className="mt-3 flex flex-wrap gap-2">
                        {section && (
                          <Button size="sm" variant="outline" onClick={() => onSection(section)}>
                            Go to {SECTION_LABELS[section]}
                          </Button>
                        )}
                        {(rec.action === "generate_image" ||
                          rec.action === "generate_video" ||
                          rec.action === "generate_voiceover") && (
                          <Button asChild size="sm" variant="outline">
                            <Link to="/studio/$id" params={{ id: campaignId }}>
                              Open Creative Studio
                            </Link>
                          </Button>
                        )}
                        {rec.action === "edit_brief" && (
                          <Button asChild size="sm" variant="outline">
                            <Link to="/onboarding/$id" params={{ id: campaignId }} hash="brief">
                              Edit the brief
                            </Link>
                          </Button>
                        )}
                        <Button size="sm" variant="ghost" onClick={onAsk}>
                          Ask SnapBrief to fix it
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

function ReviewList({
  title,
  icon,
  items,
}: {
  title: string;
  icon: React.ReactNode;
  items: string[];
}) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <h3 className="flex items-center gap-2 text-sm font-semibold">
        {icon}
        {title}
      </h3>
      {items.length === 0 ? (
        <p className="mt-2 text-xs text-muted-foreground">Nothing reported.</p>
      ) : (
        <ul className="mt-2 space-y-1 text-sm">
          {items.map((item) => (
            <li key={item} className="flex gap-2">
              <span aria-hidden className="mt-2 size-1.5 shrink-0 rounded-full bg-primary" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
