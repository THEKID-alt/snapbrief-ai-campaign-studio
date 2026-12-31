import { AppShell } from "@/components/app/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/hooks/useAuth";
import { buildUtmUrl, DEFAULT_CHECKLIST, isValidUrl } from "@/lib/launch/launch";
import { getProfile } from "@/lib/profile.functions";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2, Copy, Link2, Rocket } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/launch")({
  head: () => ({
    meta: [
      { title: "Launch — SnapBrief" },
      {
        name: "description",
        content: "Pre-launch checklist and tracking link builder for your campaign.",
      },
      { property: "og:title", content: "SnapBrief launch" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: LaunchPage,
});

function LaunchPage() {
  const { user } = useAuth();
  const fetchProfile = useServerFn(getProfile);
  const profileQuery = useQuery({ queryKey: ["profile"], queryFn: () => fetchProfile({}) });

  const [checked, setChecked] = useState<Record<string, boolean>>({});

  const [url, setUrl] = useState("");
  const [source, setSource] = useState("");
  const [medium, setMedium] = useState("");
  const [campaign, setCampaign] = useState("");
  const [term, setTerm] = useState("");
  const [content, setContent] = useState("");

  const result = buildUtmUrl({ url, source, medium, campaign, term, content });

  const toggleCheck = (id: string) => {
    setChecked((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const copyLink = async () => {
    if (!result.ok) return;
    try {
      await navigator.clipboard.writeText(result.url);
      toast.success("Tracking link copied");
    } catch {
      toast.error("Copy failed — your browser blocked clipboard access");
    }
  };

  return (
    <AppShell email={user?.email ?? null} name={profileQuery.data?.full_name ?? null}>
      <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6">
        <div className="flex items-center gap-3">
          <Rocket className="size-6 text-primary" />
          <h1 className="text-2xl font-semibold tracking-tight">Launch</h1>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          Pre-launch checklist and tracking link builder. Nothing here is saved to the database.
        </p>

        <section className="card-surface mt-6 p-5" aria-labelledby="checklist-heading">
          <h2 id="checklist-heading" className="text-sm font-semibold">
            Pre-launch checklist
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Tick items as you complete them. Progress is kept in this session only.
          </p>
          <ul className="mt-4 space-y-2">
            {DEFAULT_CHECKLIST.map((item) => (
              <li key={item.id} className="flex items-center gap-2">
                <input
                  id={`check-${item.id}`}
                  type="checkbox"
                  checked={checked[item.id] ?? false}
                  onChange={() => toggleCheck(item.id)}
                  className="size-4 rounded border-border"
                />
                <label htmlFor={`check-${item.id}`} className="text-sm">
                  {item.label}
                </label>
              </li>
            ))}
          </ul>
        </section>

        <section className="card-surface mt-6 p-5" aria-labelledby="utm-heading">
          <h2 id="utm-heading" className="text-sm font-semibold">
            Tracking link (UTM) builder
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Build a tracking URL. Existing query parameters are preserved. URL must use http or https.
          </p>
          <div className="mt-4 space-y-3">
            <div className="space-y-1">
              <label className="text-xs font-medium text-muted-foreground" htmlFor="utm-url">
                URL
              </label>
              <Input
                id="utm-url"
                type="url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://example.com/landing"
              />
              {url && !isValidUrl(url) && (
                <p className="text-xs text-destructive">URL must start with http:// or https://</p>
              )}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="text-xs font-medium text-muted-foreground" htmlFor="utm-source">
                  Source
                </label>
                <Input
                  id="utm-source"
                  value={source}
                  onChange={(e) => setSource(e.target.value)}
                  placeholder="newsletter"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-muted-foreground" htmlFor="utm-medium">
                  Medium
                </label>
                <Input
                  id="utm-medium"
                  value={medium}
                  onChange={(e) => setMedium(e.target.value)}
                  placeholder="email"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-muted-foreground" htmlFor="utm-campaign">
                  Campaign
                </label>
                <Input
                  id="utm-campaign"
                  value={campaign}
                  onChange={(e) => setCampaign(e.target.value)}
                  placeholder="spring-launch"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-muted-foreground" htmlFor="utm-term">
                  Term (optional)
                </label>
                <Input
                  id="utm-term"
                  value={term}
                  onChange={(e) => setTerm(e.target.value)}
                  placeholder="shoes"
                />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <label className="text-xs font-medium text-muted-foreground" htmlFor="utm-content">
                  Content (optional)
                </label>
                <Input
                  id="utm-content"
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="hero-cta"
                />
              </div>
            </div>
            {result.ok && (source || medium || campaign) && (
              <div className="flex items-center gap-2 rounded-lg border border-border bg-card p-3">
                <Link2 className="size-4 shrink-0 text-muted-foreground" />
                <code className="flex-1 break-all text-xs">{result.url}</code>
                <Button size="sm" variant="outline" onClick={copyLink}>
                  <Copy className="size-4" /> Copy
                </Button>
              </div>
            )}
            {!result.ok && url && (
              <p className="text-xs text-destructive">{result.error}</p>
            )}
          </div>
        </section>
      </div>
    </AppShell>
  );
}
