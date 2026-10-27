import { AppShell } from "@/components/app/AppShell";
import { CampaignNav } from "@/components/campaign/CampaignNav";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/hooks/useAuth";
import { getBuilderState } from "@/lib/lab.functions";
import { getProfile } from "@/lib/profile.functions";
import { cn } from "@/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle, ArrowLeft, ArrowRight, Check, Circle } from "lucide-react";

export const Route = createFileRoute("/_authenticated/builder/$id")({
  head: () => ({
    meta: [
      { title: "Commercial Builder — SnapBrief" },
      {
        name: "description",
        content:
          "Follow your commercial from concept and creative direction through storyboard, shot list, assets, video, voiceover and music.",
      },
      { property: "og:title", content: "SnapBrief Commercial Builder" },
      {
        property: "og:description",
        content: "The real production state of your commercial, step by step.",
      },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: BuilderPage,
});

function BuilderPage() {
  const { id } = Route.useParams();
  const { user } = useAuth();

  const fetchState = useServerFn(getBuilderState);
  const fetchProfile = useServerFn(getProfile);

  const stateQuery = useQuery({
    queryKey: ["builder", id],
    queryFn: () => fetchState({ data: { id } }),
  });
  const profileQuery = useQuery({ queryKey: ["profile"], queryFn: () => fetchProfile({}) });

  const steps = stateQuery.data?.steps ?? [];
  const doneCount = steps.filter((step) => step.done).length;
  const blocked = steps.filter(
    (step) => !step.implemented || (step.provider && !step.provider.configured),
  );

  const shell = (children: React.ReactNode) => (
    <AppShell email={user?.email ?? null} name={profileQuery.data?.full_name ?? null}>
      <div className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6">
        <Button asChild variant="ghost" size="sm" className="-ml-2">
          <Link to="/campaigns/$id" params={{ id }}>
            <ArrowLeft className="size-4" /> Campaign workspace
          </Link>
        </Button>
        <CampaignNav id={id} current="builder" />
        {children}
      </div>
    </AppShell>
  );

  if (stateQuery.isLoading) {
    return shell(
      <div className="mt-8 space-y-4">
        <Skeleton className="h-10 w-72 rounded-lg" />
        <Skeleton className="h-96 rounded-2xl" />
      </div>,
    );
  }

  if (stateQuery.isError) {
    return shell(
      <div className="card-surface mt-8 p-10 text-center">
        <h1 className="text-lg font-semibold">Builder unavailable</h1>
        <p className="mt-2 text-sm text-muted-foreground">{(stateQuery.error as Error).message}</p>
      </div>,
    );
  }

  return shell(
    <>
      <header className="mt-6">
        <h1 className="text-3xl font-semibold tracking-tight">Commercial Builder</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          The real state of your commercial. Nothing here is marked complete unless the work
          actually exists in your campaign.
        </p>
        <p className="mt-3 text-sm font-medium">
          {doneCount} of {steps.length} steps complete
        </p>
      </header>

      {blocked.length > 0 && (
        <div className="mt-6 rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-sm">
          <p className="flex items-center gap-2 font-semibold text-destructive">
            <AlertTriangle className="size-4" /> {blocked.length} step(s) cannot run in this build
          </p>
          <p className="mt-1 text-muted-foreground">
            SnapBrief writes the direction for these steps but never claims to have produced the
            media.
          </p>
        </div>
      )}

      <ol className="mt-6 space-y-3">
        {steps.map((step, index) => {
          const unavailable =
            !step.implemented || Boolean(step.provider && !step.provider.configured);
          return (
            <li
              key={step.id}
              className={cn(
                "card-surface p-5",
                step.done ? "border-primary/40" : unavailable ? "border-destructive/30" : "",
              )}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span
                    aria-hidden
                    className={cn(
                      "mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full border text-xs font-semibold",
                      step.done
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border text-muted-foreground",
                    )}
                  >
                    {step.done ? <Check className="size-4" /> : index + 1}
                  </span>
                  <div>
                    <p className="text-sm font-semibold">{step.label}</p>
                    <p className="mt-0.5 text-sm text-muted-foreground">{step.description}</p>
                    <p className="mt-2 text-sm">{step.detail}</p>
                    {step.provider && !step.provider.configured && (
                      <p className="mt-2 text-xs font-medium text-destructive">
                        NOT CONFIGURED — {step.provider.label} needs{" "}
                        {step.provider.requiredSecrets.join(" or ") || "a provider key"} in Project
                        Settings → Secrets.
                      </p>
                    )}
                    {!step.implemented && (
                      <p className="mt-1 text-xs font-medium text-muted-foreground">
                        NOT IMPLEMENTED in this build — no {step.label.toLowerCase()} can be
                        produced here.
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex flex-col items-end gap-2">
                  <Badge
                    variant={step.done ? "secondary" : unavailable ? "destructive" : "outline"}
                  >
                    {step.done ? "Done" : unavailable ? "Blocked" : "Pending"}
                  </Badge>
                  {step.route === "director" && (
                    <Button asChild size="sm" variant="outline">
                      <Link to="/director/$id" params={{ id }}>
                        AI Director <ArrowRight className="size-4" />
                      </Link>
                    </Button>
                  )}
                  {step.route === "lab" && (
                    <Button asChild size="sm" variant="outline">
                      <Link to="/lab/$id" params={{ id }}>
                        Creative Lab <ArrowRight className="size-4" />
                      </Link>
                    </Button>
                  )}
                  {step.route === "studio" && (
                    <Button asChild size="sm" variant="outline">
                      <Link to="/studio/$id" params={{ id }}>
                        Creative Studio <ArrowRight className="size-4" />
                      </Link>
                    </Button>
                  )}
                  {step.route === "workspace" && (
                    <Button asChild size="sm" variant="outline">
                      <Link to="/campaigns/$id" params={{ id }}>
                        Workspace <ArrowRight className="size-4" />
                      </Link>
                    </Button>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ol>

      <section className="card-surface mt-6 p-6">
        <h2 className="text-lg font-semibold">Readiness</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          {doneCount === steps.length
            ? "Every step that can be completed in this build is complete."
            : `${steps.length - doneCount} step(s) still outstanding. Blocked steps stay blocked until a real provider is connected.`}
        </p>
      </section>
    </>,
  );
}
