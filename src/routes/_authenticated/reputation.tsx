import { AppShell } from "@/components/app/AppShell";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/hooks/useAuth";
import { assessReputation } from "@/lib/reputation/reputation";
import { getProfile } from "@/lib/profile.functions";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle, Shield, Sparkles } from "lucide-react";
import { useState } from "react";

export const Route = createFileRoute("/_authenticated/reputation")({
  head: () => ({
    meta: [
      { title: "Reputation — SnapBrief" },
      {
        name: "description",
        content: "Assess the urgency of a complaint or mention and get a response checklist.",
      },
      { property: "og:title", content: "SnapBrief reputation" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ReputationPage,
});

const urgencyStyles: Record<string, string> = {
  low: "bg-secondary text-muted-foreground border-border",
  medium: "bg-accent/15 text-accent-foreground border-accent/30",
  high: "bg-destructive/10 text-destructive border-destructive/30",
  critical: "bg-destructive/20 text-destructive border-destructive/40",
};

function ReputationPage() {
  const { user } = useAuth();
  const fetchProfile = useServerFn(getProfile);
  const profileQuery = useQuery({ queryKey: ["profile"], queryFn: () => fetchProfile({}) });

  const [text, setText] = useState("");

  const result = assessReputation(text);

  return (
    <AppShell email={user?.email ?? null} name={profileQuery.data?.full_name ?? null}>
      <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6">
        <div className="flex items-center gap-3">
          <Shield className="size-6 text-primary" />
          <h1 className="text-2xl font-semibold tracking-tight">Reputation</h1>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          Paste a complaint or mention to get a rule-based urgency level, matched reasons, and a
          response checklist. Nothing is monitored or sent automatically.
        </p>

        <section className="card-surface mt-6 p-5" aria-labelledby="input-heading">
          <h2 id="input-heading" className="text-sm font-semibold">
            Paste complaint or mention
          </h2>
          <div className="mt-3">
            <Textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Paste a complaint, review, or social mention here..."
              rows={6}
            />
          </div>
        </section>

        {text.trim() && (
          <section className="card-surface mt-6 p-5" aria-labelledby="result-heading">
            <h2 id="result-heading" className="text-sm font-semibold">
              Assessment
            </h2>
            <div className="mt-3 flex items-center gap-2">
              <span className="text-sm text-muted-foreground">Urgency:</span>
              <span
                className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${urgencyStyles[result.urgency]}`}
              >
                {result.urgency}
              </span>
            </div>
            {result.reasons.length > 0 && (
              <div className="mt-4">
                <h3 className="text-xs font-semibold text-muted-foreground">Matched reasons</h3>
                <ul className="mt-2 space-y-1">
                  {result.reasons.map((reason, i) => (
                    <li key={i} className="flex items-start gap-2 text-sm">
                      <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
                      <span>{reason}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {result.checklist.length > 0 && (
              <div className="mt-4">
                <h3 className="text-xs font-semibold text-muted-foreground">Response checklist</h3>
                <ul className="mt-2 space-y-1">
                  {result.checklist.map((item, i) => (
                    <li key={i} className="flex items-start gap-2 text-sm">
                      <Sparkles className="mt-0.5 size-3.5 shrink-0 text-primary" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        )}
      </div>
    </AppShell>
  );
}
