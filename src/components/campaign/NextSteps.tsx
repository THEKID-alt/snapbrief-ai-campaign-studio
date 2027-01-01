import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { NextStep } from "@/lib/next-steps/next-steps";
import type { SectionType } from "@/lib/campaign-schema";
import { getNextSteps } from "@/lib/director.functions";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ArrowRight, Compass, RefreshCw } from "lucide-react";

type Props = {
  campaignId: string;
  onGenerateAll: () => void;
  onSection: (section: SectionType) => void;
  onReview: () => void;
  onAsk: () => void;
};

const TONE: Record<string, string> = {
  high: "bg-destructive/10 text-destructive border-destructive/30",
  medium: "bg-accent/15 text-accent-foreground border-accent/30",
  low: "bg-secondary text-muted-foreground border-border",
};

/** "What should I do next?" — derived from real campaign state on the server. */
export function NextSteps({ campaignId, onGenerateAll, onSection, onReview, onAsk }: Props) {
  const fetchSteps = useServerFn(getNextSteps);
  const query = useQuery({
    queryKey: ["next-steps", campaignId],
    queryFn: () => fetchSteps({ data: { id: campaignId } }),
  });

  return (
    <section className="card-surface p-5" aria-labelledby="next-steps-heading">
      <div className="flex items-center justify-between gap-3">
        <h2 id="next-steps-heading" className="flex items-center gap-2 text-sm font-semibold">
          <Compass className="size-4 text-primary" /> What should I do next?
        </h2>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => query.refetch()}
          disabled={query.isFetching}
          aria-label="Refresh recommendations"
        >
          <RefreshCw className={query.isFetching ? "size-4 animate-spin" : "size-4"} />
        </Button>
      </div>

      {query.isLoading ? (
        <div className="mt-4 space-y-2">
          <Skeleton className="h-16 rounded-lg" />
          <Skeleton className="h-16 rounded-lg" />
        </div>
      ) : query.isError ? (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm">
          <p className="text-destructive">
            {(query.error as Error).message || "Could not load recommendations."}
          </p>
          <Button size="sm" variant="outline" onClick={() => query.refetch()}>
            Try again
          </Button>
        </div>
      ) : (query.data?.steps ?? []).length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">
          You're all caught up on this campaign's next steps.
        </p>
      ) : (
        <ul className="mt-4 space-y-3">
          {(query.data?.steps ?? []).map((step: NextStep) => (
            <li key={step.id} className="rounded-xl border border-border bg-card p-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold">{step.title}</span>
                <Badge variant="outline" className={TONE[step.priority] ?? TONE["low"]}>
                  {step.priority}
                </Badge>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">{step.detail}</p>
              <div className="mt-3">
                {step.action === "onboarding" ? (
                  <Button asChild size="sm" variant="outline">
                    <Link to="/onboarding/$id" params={{ id: campaignId }} hash={step.target}>
                      Open onboarding <ArrowRight className="size-4" />
                    </Link>
                  </Button>
                ) : step.action === "studio" ? (
                  <Button asChild size="sm" variant="outline">
                    <Link to="/studio/$id" params={{ id: campaignId }}>
                      Open Creative Studio <ArrowRight className="size-4" />
                    </Link>
                  </Button>
                ) : step.action === "generate" ? (
                  <Button size="sm" variant="outline" onClick={onGenerateAll}>
                    Generate campaign content
                  </Button>
                ) : step.action === "section" ? (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => onSection(step.target as SectionType)}
                  >
                    Go to that section
                  </Button>
                ) : step.action === "review" ? (
                  <Button size="sm" variant="outline" onClick={onReview}>
                    Run campaign review
                  </Button>
                ) : (
                  <Button size="sm" variant="outline" onClick={onAsk}>
                    Ask SnapBrief
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
