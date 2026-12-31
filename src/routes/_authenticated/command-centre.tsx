import { AppShell } from "@/components/app/AppShell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/hooks/useAuth";
import { listCampaigns } from "@/lib/campaigns.functions";
import {
  CampaignSummary,
  categorizeCampaigns,
  campaignNeedsAttention,
  isDraft,
  isRecentlyUpdated,
  RECENTLY_UPDATED_DAYS,
  sortByUpdatedAt,
  suggestedAction,
} from "@/lib/command/command";
import { detectOpportunities, hasOpportunities } from "@/lib/opportunities/opportunities";
import { getProfile } from "@/lib/profile.functions";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle, Clock, Printer, RefreshCw, Rocket, Target } from "lucide-react";
import { ReactNode, useMemo } from "react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/command-centre")({
  head: () => ({
    meta: [
      { title: "Command Centre — SnapBrief" },
      {
        name: "description",
        content:
          "See which campaigns need attention, which drafts to finish and what to do next, one suggested action per campaign.",
      },
      { property: "og:title", content: "Command Centre — SnapBrief" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: CommandCentrePage,
});

const statusStyles: Record<string, string> = {
  draft: "bg-muted text-muted-foreground",
  generating: "bg-accent/20 text-accent-foreground",
  ready: "bg-success/15 text-success",
  error: "bg-destructive/10 text-destructive",
};

const statusLabels: Record<string, string> = {
  draft: "Draft",
  generating: "Generating",
  ready: "Ready",
  error: "Needs attention",
};

function formatUpdatedAt(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function CampaignCard({ campaign }: { campaign: CampaignSummary }) {
  const action = suggestedAction(campaign);
  const missing = campaign.total_sections - campaign.section_count;
  return (
    <article className="card-surface p-4 rounded-xl border border-border">
      <div className="flex items-start justify-between gap-3 mb-2">
        <div>
          <h3 className="font-semibold">{campaign.name}</h3>
          <p className="text-xs text-muted-foreground">
            Updated {formatUpdatedAt(campaign.updated_at)}
          </p>
        </div>
        <Badge variant="outline" className={statusStyles[campaign.status] ?? statusStyles["draft"]}>
          {statusLabels[campaign.status] ?? campaign.status}
        </Badge>
      </div>
      {missing > 0 && (
        <p className="mb-3 text-xs text-muted-foreground">
          {campaign.section_count} of {campaign.total_sections} sections generated
        </p>
      )}
      <div className="mb-3 text-sm">{action.description}</div>
      <div className="flex items-center gap-2">
        <Link
          to="/campaigns/$id"
          params={{ id: campaign.id }}
          className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
        >
          Open campaign <Rocket className="size-3.5" />
        </Link>
        <Link
          to="/report/$id"
          params={{ id: campaign.id }}
          className="inline-flex items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground hover:underline"
        >
          View report <Printer className="size-3.5" />
        </Link>
      </div>
    </article>
  );
}

function Section({
  title,
  icon,
  campaigns,
  emptyMessage,
}: {
  title: string;
  icon: ReactNode;
  campaigns: CampaignSummary[];
  emptyMessage: string;
}) {
  if (campaigns.length === 0) {
    return (
      <section className="mt-8 card-surface p-6 rounded-xl border border-border">
        <div className="flex items-center gap-2 mb-3">
          {icon}
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            {title}
          </h2>
        </div>
        <p className="text-sm text-muted-foreground">{emptyMessage}</p>
      </section>
    );
  }
  return (
    <section className="mt-8 card-surface p-6 rounded-xl border border-border">
      <div className="flex items-center gap-2 mb-4">
        {icon}
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          {title}
        </h2>
        <span className="ml-auto text-xs font-semibold bg-secondary px-2 py-0.5 rounded text-secondary-foreground">
          {campaigns.length}
        </span>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {campaigns.map((campaign) => (
          <CampaignCard key={campaign.id} campaign={campaign} />
        ))}
      </div>
    </section>
  );
}

function CommandCentrePage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const fetchCampaigns = useServerFn(listCampaigns);
  const fetchProfile = useServerFn(getProfile);

  const campaignsQuery = useQuery({
    queryKey: ["command-centre"],
    queryFn: () => fetchCampaigns({ data: {} }),
  });
  const profileQuery = useQuery({ queryKey: ["profile"], queryFn: () => fetchProfile({}) });

  const retry = () => campaignsQuery.refetch();

  const campaigns = useMemo<CampaignSummary[]>(
    () => campaignsQuery.data ?? [],
    [campaignsQuery.data],
  );
  const now = new Date();
  const { needsAttention, drafts, recentlyUpdated } = useMemo(
    () => categorizeCampaigns(sortByUpdatedAt(campaigns), now),
    [campaigns, now],
  );
  const opportunities = useMemo(() => detectOpportunities(campaigns, now), [campaigns, now]);

  const profile = profileQuery.data;

  return (
    <AppShell email={user?.email ?? null} name={profile?.full_name ?? null} hideCreate>
      <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6">
        <header className="mb-8">
          <h1 className="flex items-center gap-2 text-3xl font-semibold tracking-tight">
            <Target className="size-6 text-primary" /> Command Centre
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            Where to focus next across your {campaigns.length} campaign
            {campaigns.length === 1 ? "" : "s"}. Every suggestion links straight to the campaign.
          </p>
        </header>

        {campaignsQuery.isLoading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((key) => (
              <Skeleton key={key} className="h-48 rounded-2xl" />
            ))}
          </div>
        ) : campaignsQuery.isError ? (
          <div className="card-surface p-8 text-center">
            <AlertTriangle className="mx-auto size-6 mb-2 text-destructive" />
            <p className="text-sm text-muted-foreground">
              We couldn't load your campaigns. {(campaignsQuery.error as Error).message}
            </p>
            <Button variant="outline" onClick={retry} className="mt-4">
              <RefreshCw className="size-4 mr-2" /> Try again
            </Button>
          </div>
        ) : (
          <>
            {hasOpportunities(opportunities) && (
              <section className="mt-8 card-surface p-6 rounded-xl border border-border">
                <div className="flex items-center gap-2 mb-4">
                  <Target className="size-5 text-primary" />
                  <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                    Opportunities
                  </h2>
                  <span className="ml-auto text-xs font-semibold bg-secondary px-2 py-0.5 rounded text-secondary-foreground">
                    {opportunities.length}
                  </span>
                </div>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {opportunities.map((opportunity) => (
                    <article
                      key={opportunity.id}
                      className="card-surface p-4 rounded-xl border border-border"
                    >
                      <div className="mb-2 flex items-start justify-between gap-3">
                        <h3 className="font-semibold">{opportunity.title}</h3>
                        <Badge
                          variant="outline"
                          className={
                            opportunity.priority === "high"
                              ? "bg-destructive/10 text-destructive"
                              : opportunity.priority === "medium"
                                ? "bg-accent/20 text-accent-foreground"
                                : "bg-muted text-muted-foreground"
                          }
                        >
                          {opportunity.priority}
                        </Badge>
                      </div>
                      <p className="mb-1 text-sm text-muted-foreground">
                        {opportunity.campaignName}
                      </p>
                      <p className="mb-3 text-sm">{opportunity.description}</p>
                      <Link
                        to="/campaigns/$id"
                        params={{ id: opportunity.campaignId }}
                        className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
                      >
                        Open campaign <Rocket className="size-3.5" />
                      </Link>
                    </article>
                  ))}
                </div>
              </section>
            )}
            <Section
              title="Needs attention"
              icon={<AlertTriangle className="size-5 text-destructive" />}
              campaigns={needsAttention}
              emptyMessage="No campaigns need attention right now."
            />
            <Section
              title="Drafts to finish"
              icon={<Rocket className="size-5 text-accent-foreground" />}
              campaigns={drafts}
              emptyMessage="No drafts to finish. Create a new campaign to get started."
            />
            <Section
              title={`Recently updated (last ${RECENTLY_UPDATED_DAYS} days)`}
              icon={<Clock className="size-5 text-muted-foreground" />}
              campaigns={recentlyUpdated}
              emptyMessage="No recently updated campaigns."
            />
            {campaigns.length > 0 && (
              <Section
                title="All campaigns"
                icon={<Target className="size-5 text-muted-foreground" />}
                campaigns={sortByUpdatedAt(campaigns)}
                emptyMessage="No campaigns."
              />
            )}
            {campaigns.length === 0 && (
              <div className="mt-8 card-surface p-8 text-center rounded-xl border border-border">
                <p className="text-sm text-muted-foreground">
                  No campaigns yet.{" "}
                  <Link to="/campaigns/new" className="text-primary hover:underline font-medium">
                    Create your first campaign
                  </Link>
                </p>
              </div>
            )}
          </>
        )}
      </div>
    </AppShell>
  );
}
