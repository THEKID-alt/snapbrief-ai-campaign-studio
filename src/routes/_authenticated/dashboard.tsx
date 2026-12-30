import { AppShell } from "@/components/app/AppShell";
import { DemoBadge } from "@/components/DemoNotice";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/hooks/useAuth";
import {
  deleteCampaign,
  duplicateCampaign,
  listCampaigns,
  renameCampaign,
} from "@/lib/campaigns.functions";
import { matchesCampaignStatusFilter } from "@/lib/channels/registry";
import { getProfile } from "@/lib/profile.functions";
import { cn } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowRight,
  Clock,
  Copy,
  Layers,
  MoreHorizontal,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard — SnapBrief campaigns" },
      { name: "description", content: "All of your SnapBrief marketing campaigns in one place." },
      { property: "og:title", content: "SnapBrief dashboard" },
      { property: "og:description", content: "Manage and generate marketing campaigns." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Dashboard,
});

const STATUS_FILTERS = ["all", "draft", "ready", "error"] as const;
const STATUS_FILTER_LABELS: Record<(typeof STATUS_FILTERS)[number], string> = {
  all: "All",
  draft: "Draft",
  ready: "Ready",
  error: "Needs attention",
};

const statusStyles: Record<string, string> = {
  draft: "bg-muted text-muted-foreground",
  generating: "bg-accent/20 text-accent-foreground",
  ready: "bg-success/15 text-success",
  error: "bg-destructive/10 text-destructive",
};

const statusLabels: Record<string, string> = {
  draft: "Draft",
  generating: "Interrupted",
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

function Dashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<(typeof STATUS_FILTERS)[number]>("all");

  const fetchCampaigns = useServerFn(listCampaigns);
  const fetchProfile = useServerFn(getProfile);
  const duplicate = useServerFn(duplicateCampaign);
  const remove = useServerFn(deleteCampaign);
  const rename = useServerFn(renameCampaign);

  const campaignsQuery = useQuery({
    queryKey: ["campaigns"],
    queryFn: () => fetchCampaigns({ data: {} }),
  });

  const profileQuery = useQuery({ queryKey: ["profile"], queryFn: () => fetchProfile({}) });

  const duplicateMutation = useMutation({
    mutationFn: (id: string) => duplicate({ data: { id } }),
    onSuccess: async (result) => {
      await queryClient.invalidateQueries({ queryKey: ["campaigns"] });
      toast.success("Campaign duplicated");
      await navigate({ to: "/campaigns/$id", params: { id: result.id } });
    },
    onError: (error: Error) => toast.error("Could not duplicate", { description: error.message }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => remove({ data: { id } }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["campaigns"] });
      toast.success("Campaign deleted");
    },
    onError: (error: Error) => toast.error("Could not delete", { description: error.message }),
  });

  const renameMutation = useMutation({
    mutationFn: (data: { id: string; name: string }) => rename({ data }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["campaigns"] });
      toast.success("Campaign renamed");
    },
    onError: (error: Error) => toast.error("Could not rename", { description: error.message }),
  });

  const campaigns = useMemo(() => campaignsQuery.data ?? [], [campaignsQuery.data]);
  const filtered = useMemo(
    () =>
      campaigns.filter((campaign) => {
        const matchesStatus = matchesCampaignStatusFilter(campaign.status, status);
        const query = search.trim().toLowerCase();
        const product = campaign.product as { name?: string; brandName?: string } | null;
        const matchesSearch =
          !query ||
          campaign.name.toLowerCase().includes(query) ||
          (product?.name?.toLowerCase().includes(query) ?? false) ||
          (product?.brandName?.toLowerCase().includes(query) ?? false);
        return matchesStatus && matchesSearch;
      }),
    [campaigns, search, status],
  );

  const profile = profileQuery.data;
  const creditsUsed = profile?.ai_credits_used ?? 0;
  const creditsLimit = profile?.ai_credits_limit ?? 0;

  return (
    <AppShell email={user?.email ?? null} name={profile?.full_name ?? null}>
      <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight">
              {profile?.full_name
                ? `Welcome back, ${profile.full_name.split(" ")[0]}`
                : "Your campaigns"}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {campaigns.length} campaign{campaigns.length === 1 ? "" : "s"} · {creditsUsed} of{" "}
              {creditsLimit} generations recorded
            </p>
          </div>
          <Button asChild size="lg">
            <Link to="/campaigns/new">
              <Plus className="size-4" /> New campaign
            </Link>
          </Button>
        </div>

        <div className="mt-8 flex flex-wrap items-center gap-3">
          <div className="relative w-full min-w-0 sm:min-w-56 sm:flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search campaigns"
              className="pl-9"
              aria-label="Search campaigns"
            />
          </div>
          <div className="flex w-full flex-wrap gap-1 rounded-lg border border-border bg-card p-1 sm:w-auto">
            {STATUS_FILTERS.map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => setStatus(option)}
                className={cn(
                  "rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
                  status === option
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {STATUS_FILTER_LABELS[option]}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-6">
          {campaignsQuery.isLoading ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {[0, 1, 2].map((key) => (
                <Skeleton key={key} className="h-40 rounded-2xl" />
              ))}
            </div>
          ) : campaignsQuery.isError ? (
            <div role="alert" className="card-surface p-8 text-center">
              <p className="text-sm text-muted-foreground">
                We couldn't load your campaigns.{" "}
                {campaignsQuery.error instanceof Error
                  ? campaignsQuery.error.message
                  : "Please try again."}
              </p>
              <Button
                className="mt-4"
                variant="outline"
                disabled={campaignsQuery.isFetching}
                onClick={() => campaignsQuery.refetch()}
              >
                {campaignsQuery.isFetching ? "Retrying..." : "Try again"}
              </Button>
            </div>
          ) : filtered.length === 0 ? (
            <div className="card-surface flex flex-col items-center px-6 py-16 text-center">
              <span className="flex size-12 items-center justify-center rounded-2xl bg-secondary">
                <Sparkles className="size-6 text-accent" />
              </span>
              <h2 className="mt-4 text-lg font-semibold">
                {campaigns.length === 0
                  ? "Create your first campaign"
                  : "No campaigns match those filters"}
              </h2>
              <p className="mt-1 max-w-sm text-sm text-muted-foreground">
                Describe your product once and SnapBrief writes the strategy, ads, social posts,
                email, video script and landing page copy.
              </p>
              {campaigns.length === 0 ? (
                <Button asChild className="mt-6">
                  <Link to="/campaigns/new">
                    <Plus className="size-4" /> New campaign
                  </Link>
                </Button>
              ) : (
                <Button
                  variant="outline"
                  className="mt-6"
                  onClick={() => {
                    setSearch("");
                    setStatus("all");
                  }}
                >
                  Clear filters
                </Button>
              )}
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filtered.map((campaign) => {
                const product = campaign.product as { name?: string; brandName?: string } | null;
                return (
                  <div
                    key={campaign.id}
                    className="card-surface hover-lift flex min-w-0 flex-col p-5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={cn(
                            "rounded-full px-2.5 py-1 text-xs font-semibold",
                            statusStyles[campaign.status] ?? "bg-muted text-muted-foreground",
                          )}
                        >
                          {statusLabels[campaign.status] ?? campaign.status}
                        </span>
                        {campaign.status === "ready" &&
                          campaign.section_count > 0 &&
                          campaign.section_count < campaign.total_sections && (
                            <span className="rounded-full bg-accent/20 px-2 py-0.5 text-[11px] font-medium text-accent-foreground">
                              Partial
                            </span>
                          )}
                      </div>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Actions for ${campaign.name}`}
                          >
                            <MoreHorizontal className="size-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem
                            disabled={renameMutation.isPending}
                            onClick={() => {
                              const name = window.prompt("Campaign name", campaign.name)?.trim();
                              if (!name || name === campaign.name) return;
                              if (name.length < 2 || name.length > 160) {
                                toast.error("Use a name between 2 and 160 characters.");
                                return;
                              }
                              renameMutation.mutate({ id: campaign.id, name });
                            }}
                          >
                            Rename
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            disabled={duplicateMutation.isPending}
                            onClick={() => duplicateMutation.mutate(campaign.id)}
                          >
                            <Copy className="size-4" /> Duplicate
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            disabled={deleteMutation.isPending}
                            className="text-destructive focus:text-destructive"
                            onClick={() => {
                              if (
                                window.confirm(`Delete "${campaign.name}"? This cannot be undone.`)
                              ) {
                                deleteMutation.mutate(campaign.id);
                              }
                            }}
                          >
                            <Trash2 className="size-4" /> Delete
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>

                    <Link
                      to="/campaigns/$id"
                      params={{ id: campaign.id }}
                      className="mt-3 block break-words text-lg font-semibold leading-snug hover:underline"
                    >
                      {campaign.name}
                    </Link>
                    <p className="mt-1 line-clamp-2 break-words text-sm text-muted-foreground">
                      {product?.brandName ? `${product.brandName} · ` : ""}
                      {product?.name ?? "Untitled product"}
                    </p>

                    <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        <Layers className="size-3.5" />
                        {campaign.section_count === 0
                          ? "No assets generated yet"
                          : `${campaign.section_count}/${campaign.total_sections} channels · ${campaign.asset_count} asset${campaign.asset_count === 1 ? "" : "s"}`}
                      </span>
                      <span
                        className="inline-flex items-center gap-1"
                        title={new Date(campaign.updated_at).toLocaleString()}
                      >
                        <Clock className="size-3.5" />
                        Updated {formatUpdatedAt(campaign.updated_at)}
                      </span>
                    </div>

                    <div className="mt-auto flex items-center justify-between gap-2 pt-4">
                      <Button asChild size="sm" variant="outline">
                        <Link to="/campaigns/$id" params={{ id: campaign.id }}>
                          {campaign.status === "error" || campaign.status === "generating"
                            ? "Resume & retry"
                            : campaign.section_count === 0
                              ? "Generate assets"
                              : campaign.section_count < campaign.total_sections
                                ? "Finish missing"
                                : "Open workspace"}
                          <ArrowRight className="size-3.5" />
                        </Link>
                      </Button>
                      {campaign.is_demo && <DemoBadge />}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
