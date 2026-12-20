import { AppShell } from "@/components/app/AppShell";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/hooks/useAuth";
import { getProviderStatus } from "@/lib/director.functions";
import { getProfile } from "@/lib/profile.functions";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2, Plug, XCircle } from "lucide-react";

export const Route = createFileRoute("/_authenticated/providers")({
  head: () => ({
    meta: [
      { title: "AI providers — SnapBrief" },
      {
        name: "description",
        content:
          "See exactly which AI providers are connected to your SnapBrief workspace and which environment variables enable the rest.",
      },
      { property: "og:title", content: "SnapBrief AI providers" },
      { property: "og:description", content: "Honest, per-provider configuration status." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ProvidersPage,
});

function ProvidersPage() {
  const { user } = useAuth();
  const fetchProviders = useServerFn(getProviderStatus);
  const fetchProfile = useServerFn(getProfile);

  const providerQuery = useQuery({ queryKey: ["providers"], queryFn: () => fetchProviders({}) });
  const profileQuery = useQuery({ queryKey: ["profile"], queryFn: () => fetchProfile({}) });

  return (
    <AppShell email={user?.email ?? null} name={profileQuery.data?.full_name ?? null} hideCreate>
      <header>
        <h1 className="flex items-center gap-2 text-3xl font-semibold tracking-tight">
          <Plug className="size-6 text-primary" /> AI providers
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          SnapBrief never pretends a capability exists. Anything marked NOT CONFIGURED is genuinely
          unavailable until the listed environment variable is added in Project Settings → Secrets.
          A provider marked "Key present — not wired up" has its secret configured, but no request
          to it is implemented in this build, so it has not produced anything. Secret values are
          only ever read server-side and are never displayed here.
        </p>
      </header>

      {providerQuery.isLoading ? (
        <div className="mt-8 space-y-3">
          <Skeleton className="h-28 rounded-2xl" />
          <Skeleton className="h-28 rounded-2xl" />
          <Skeleton className="h-28 rounded-2xl" />
        </div>
      ) : providerQuery.isError ? (
        <p className="mt-8 text-sm text-destructive">
          {(providerQuery.error as Error).message || "Could not load provider status."}
        </p>
      ) : (
        <ul className="mt-8 space-y-3">
          {(providerQuery.data ?? []).map((provider) => (
            <li key={provider.id} className="card-surface p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold">{provider.label}</h2>
                  <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
                    {provider.capability}
                  </p>
                </div>
                {provider.configured && provider.implemented ? (
                  <Badge variant="outline" className="border-primary/30 bg-primary/10 text-primary">
                    <CheckCircle2 className="size-3" /> Connected
                  </Badge>
                ) : provider.configured ? (
                  <Badge variant="outline" className="border-border bg-secondary text-muted-foreground">
                    <Plug className="size-3" /> Key present — not wired up
                  </Badge>
                ) : (
                  <Badge
                    variant="outline"
                    className="border-destructive/30 bg-destructive/5 text-destructive"
                  >
                    <XCircle className="size-3" /> NOT CONFIGURED
                  </Badge>
                )}
              </div>

              <dl className="mt-4 grid gap-3 text-xs sm:grid-cols-3">
                <div>
                  <dt className="font-semibold uppercase tracking-wide text-muted-foreground">
                    Model
                  </dt>
                  <dd className="mt-1 font-mono">{provider.model ?? "—"}</dd>
                </div>
                <div>
                  <dt className="font-semibold uppercase tracking-wide text-muted-foreground">
                    Required environment variable{provider.requiredSecrets.length > 1 ? "s" : ""}
                  </dt>
                  <dd className="mt-1 flex flex-wrap gap-1">
                    {provider.requiredSecrets.map((secret) => (
                      <code key={secret} className="rounded bg-secondary px-1.5 py-0.5 font-mono">
                        {secret}
                      </code>
                    ))}
                  </dd>
                </div>
                <div>
                  <dt className="font-semibold uppercase tracking-wide text-muted-foreground">
                    In use
                  </dt>
                  <dd className="mt-1 font-mono">{provider.activeSecret ?? "none"}</dd>
                </div>
              </dl>

              <p className="mt-3 text-xs text-muted-foreground">{provider.note}</p>
            </li>
          ))}
        </ul>
      )}
    </AppShell>
  );
}
