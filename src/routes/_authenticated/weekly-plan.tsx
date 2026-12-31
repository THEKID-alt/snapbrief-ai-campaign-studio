import { AppShell } from "@/components/app/AppShell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/hooks/useAuth";
import { listCampaigns } from "@/lib/campaigns.functions";
import { getProfile } from "@/lib/profile.functions";
import { cn } from "@/lib/utils";
import {
  buildWeeklyPlan,
  WEEKLY_KIND_LABELS,
  type WeeklyActionKind,
} from "@/lib/weekly/weekly";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ArrowRight, CalendarDays, Check, Info, Plus, RotateCcw } from "lucide-react";
import { useMemo, useState } from "react";

export const Route = createFileRoute("/_authenticated/weekly-plan")({
  head: () => ({
    meta: [
      { title: "Weekly Plan — SnapBrief" },
      {
        name: "description",
        content:
          "Rule-based 7-day marketing action checklist built from your existing SnapBrief campaigns.",
      },
      { property: "og:title", content: "Weekly Plan — SnapBrief" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: WeeklyPlanPage,
});

const KIND_STYLES: Record<WeeklyActionKind, string> = {
  fix_error: "bg-destructive/10 text-destructive",
  finish_draft: "bg-accent/20 text-accent-foreground",
  post_ready: "bg-success/15 text-success",
  review_old: "bg-muted text-muted-foreground",
};

const KIND_FILTERS: Array<"all" | WeeklyActionKind> = [
  "all",
  "fix_error",
  "finish_draft",
  "post_ready",
  "review_old",
];

function WeeklyPlanPage() {
  const { user } = useAuth();
  const fetchCampaigns = useServerFn(listCampaigns);
  const fetchProfile = useServerFn(getProfile);

  const campaignsQuery = useQuery({
    queryKey: ["campaigns"],
    queryFn: () => fetchCampaigns({ data: {} }),
  });
  const profileQuery = useQuery({
    queryKey: ["profile"],
    queryFn: () => fetchProfile({}),
  });

  const [tickedIds, setTickedIds] = useState<Record<string, boolean>>({});
  const [kindFilter, setKindFilter] = useState<"all" | WeeklyActionKind>("all");

  const plan = useMemo(
    () => buildWeeklyPlan(campaignsQuery.data ?? []),
    [campaignsQuery.data],
  );

  const filteredPlan = useMemo(
    () =>
      kindFilter === "all" ? plan : plan.filter((item) => item.kind === kindFilter),
    [plan, kindFilter],
  );

  const tickedCount = useMemo(
    () => plan.filter((item) => Boolean(tickedIds[item.id])).length,
    [plan, tickedIds],
  );

  const toggleItem = (id: string) => {
    setTickedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <AppShell email={user?.email ?? null} name={profileQuery.data?.full_name ?? null}>
      <div className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="flex items-center gap-2 text-3xl font-semibold tracking-tight">
              <CalendarDays className="size-7 shrink-0 text-primary" />
              Weekly marketing plan
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
              Suggested actions for the next 7 days based on your existing campaigns.
            </p>
          </div>
          {plan.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-medium text-muted-foreground">
                {tickedCount} of {plan.length} ticked
              </span>
              {tickedCount > 0 && (
                <Button variant="outline" size="sm" onClick={() => setTickedIds({})}>
                  <RotateCcw className="size-3.5" /> Clear ticks
                </Button>
              )}
            </div>
          )}
        </header>

        <div
          role="note"
          className="mt-6 flex items-start gap-2.5 rounded-xl border border-border bg-secondary/50 px-4 py-3 text-xs text-muted-foreground"
        >
          <Info className="mt-0.5 size-4 shrink-0 text-primary" />
          <p>
            This checklist is generated locally from your campaign statuses. Ticking items is for
            your own tracking in this view — nothing is saved, published, or sent.
          </p>
        </div>

        {campaignsQuery.isLoading ? (
          <div className="mt-8 space-y-3">
            {[0, 1, 2, 3].map((key) => (
              <Skeleton key={key} className="h-24 rounded-2xl" />
            ))}
          </div>
        ) : campaignsQuery.isError ? (
          <div role="alert" className="card-surface mt-8 space-y-4 p-8 text-center">
            <p className="text-sm text-destructive">
              Could not load your campaigns to build the weekly plan.{" "}
              {campaignsQuery.error instanceof Error
                ? campaignsQuery.error.message
                : "Please try again."}
            </p>
            <Button
              variant="outline"
              disabled={campaignsQuery.isFetching}
              onClick={() => campaignsQuery.refetch()}
            >
              {campaignsQuery.isFetching ? "Retrying..." : "Try again"}
            </Button>
          </div>
        ) : plan.length === 0 ? (
          <div className="card-surface mt-8 flex flex-col items-center px-6 py-16 text-center">
            <span className="flex size-12 items-center justify-center rounded-2xl bg-secondary">
              <CalendarDays className="size-6 text-primary" />
            </span>
            <h2 className="mt-4 text-lg font-semibold">No campaigns to plan yet</h2>
            <p className="mt-1 max-w-sm text-sm text-muted-foreground">
              Create your first campaign and SnapBrief will turn its status into a 7-day action
              checklist here.
            </p>
            <Button asChild className="mt-6">
              <Link to="/campaigns/new">
                <Plus className="size-4" /> New campaign
              </Link>
            </Button>
          </div>
        ) : (
          <>
            <div className="mt-6 flex flex-wrap gap-1.5">
              {KIND_FILTERS.map((filter) => (
                <button
                  key={filter}
                  type="button"
                  onClick={() => setKindFilter(filter)}
                  className={cn(
                    "rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors",
                    kindFilter === filter
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-card text-muted-foreground hover:text-foreground",
                  )}
                >
                  {filter === "all" ? "All actions" : WEEKLY_KIND_LABELS[filter]}
                </button>
              ))}
            </div>

            {filteredPlan.length === 0 ? (
              <div className="card-surface mt-6 p-8 text-center">
                <p className="text-sm text-muted-foreground">
                  No suggested actions in this category right now.
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-4"
                  onClick={() => setKindFilter("all")}
                >
                  Show all actions
                </Button>
              </div>
            ) : (
              <ul className="mt-6 space-y-3">
                {filteredPlan.map((item) => {
                  const ticked = Boolean(tickedIds[item.id]);
                  return (
                    <li
                      key={item.id}
                      className={cn(
                        "card-surface flex flex-col gap-3 p-4 transition-opacity sm:flex-row sm:items-center sm:justify-between",
                        ticked && "opacity-65",
                      )}
                    >
                      <div className="flex min-w-0 items-start gap-3">
                        <button
                          type="button"
                          role="checkbox"
                          aria-checked={ticked}
                          aria-label={`Mark "${item.title}" as done`}
                          onClick={() => toggleItem(item.id)}
                          className={cn(
                            "mt-0.5 flex size-5 shrink-0 items-center justify-center rounded border transition-colors",
                            ticked
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-input bg-background hover:border-ring",
                          )}
                        >
                          {ticked && <Check className="size-3.5" />}
                        </button>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-medium text-muted-foreground">
                              {item.dayLabel}
                            </span>
                            <Badge variant="outline" className={KIND_STYLES[item.kind]}>
                              {item.kindLabel}
                            </Badge>
                          </div>
                          <p
                            className={cn(
                              "mt-1 break-words text-sm font-semibold",
                              ticked && "line-through",
                            )}
                          >
                            {item.title}
                          </p>
                          <p className="mt-0.5 break-words text-xs text-muted-foreground">
                            {item.description}
                          </p>
                        </div>
                      </div>

                      <div className="shrink-0 pl-8 sm:pl-0">
                        <Button asChild size="sm" variant="outline">
                          <Link to="/campaigns/$id" params={{ id: item.campaignId }}>
                            Open campaign
                            <ArrowRight className="size-3.5" />
                          </Link>
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        )}
      </div>
    </AppShell>
  );
}
