import { Logo } from "@/components/brand/Logo";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Mail, Megaphone, PenLine, Sparkles, Target, Video } from "lucide-react";
import type { ReactNode } from "react";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "SnapBrief — AI marketing campaigns for small teams" },
      {
        name: "description",
        content:
          "Turn one product description into a full campaign: strategy, ads, social posts, emails, video briefs and a landing page. Built for small businesses and creators.",
      },
      { property: "og:title", content: "SnapBrief — AI marketing campaigns for small teams" },
      {
        property: "og:description",
        content:
          "Describe your product once. SnapBrief writes the strategy, ads, social posts, emails and landing copy you can edit and export.",
      },
    ],
  }),
  component: Landing,
});

const sections = [
  {
    icon: <Target className="size-5" />,
    title: "Campaign strategy",
    body: "Positioning, key messages, channel mix and a launch sequence you can act on today.",
  },
  {
    icon: <Megaphone className="size-5" />,
    title: "Ad copy variations",
    body: "Headlines, primary text and CTAs written per platform, with variants to test.",
  },
  {
    icon: <PenLine className="size-5" />,
    title: "Social posts",
    body: "On-brand captions and hooks for each network, with hashtag suggestions.",
  },
  {
    icon: <Mail className="size-5" />,
    title: "Email sequence",
    body: "Subject lines, preview text and body copy for launch and follow-up sends.",
  },
  {
    icon: <Video className="size-5" />,
    title: "Video briefs",
    body: "Shot-by-shot outlines with hooks, voiceover and on-screen text.",
  },
  {
    icon: <Sparkles className="size-5" />,
    title: "Landing page copy",
    body: "Hero, benefits, social proof and FAQ sections ready to paste into your site.",
  },
];

const steps = [
  {
    n: "01",
    title: "Describe the product",
    body: "Name, what it does, price and any images you have.",
  },
  {
    n: "02",
    title: "Pick objective & audience",
    body: "Awareness, launch, sales — plus who you're talking to.",
  },
  {
    n: "03",
    title: "Generate & refine",
    body: "Edit any section, regenerate what you don't love, export as Markdown.",
  },
];

function Landing() {
  const { isAuthenticated, loading } = useAuth();
  const primaryTo = isAuthenticated ? "/dashboard" : "/auth";

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-40 border-b border-border bg-background/80 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-4 sm:px-6">
          <Logo />
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <Button asChild variant="ghost" size="sm">
              <Link to={primaryTo}>{isAuthenticated ? "Dashboard" : "Sign in"}</Link>
            </Button>
            <Button asChild size="sm">
              <Link to={isAuthenticated ? "/campaigns/new" : "/auth"}>
                {isAuthenticated ? "New campaign" : "Start free"}
                <ArrowRight className="size-4" />
              </Link>
            </Button>
          </div>
        </div>
      </header>

      <main>
        <section className="relative overflow-hidden border-b border-border">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 -top-40 h-80 bg-primary/10 blur-3xl"
          />
          <div className="relative mx-auto max-w-6xl px-4 py-20 sm:px-6 sm:py-28">
            <span className="inline-flex items-center gap-2 rounded-full border border-border bg-secondary px-3 py-1 text-xs font-medium text-secondary-foreground">
              <Sparkles className="size-3.5 text-accent" />
              AI campaign generator
            </span>
            <h1 className="text-display mt-6 max-w-3xl text-4xl font-semibold leading-[1.05] tracking-tight sm:text-6xl">
              One product description. A whole marketing campaign.
            </h1>
            <p className="mt-6 max-w-2xl text-lg text-muted-foreground">
              SnapBrief turns a short brief into strategy, ad copy, social posts, emails, video
              briefs and landing page copy — all editable, all exportable. Made for small businesses
              and creators without a marketing team.
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-3">
              <Button asChild size="lg">
                <Link to={primaryTo}>
                  {isAuthenticated ? "Go to dashboard" : "Create your first campaign"}
                  <ArrowRight className="size-4" />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <a href="#how-it-works">See how it works</a>
              </Button>
            </div>
            <p className="mt-4 text-sm text-muted-foreground">
              {loading ? "\u00A0" : "No credit card required."}
            </p>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
          <h2 className="text-display text-2xl font-semibold tracking-tight sm:text-3xl">
            Everything a launch needs
          </h2>
          <p className="mt-3 max-w-2xl text-muted-foreground">
            Each campaign is generated as six editable sections. Regenerate any one on its own.
          </p>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {sections.map((s) => (
              <Card key={s.title} icon={s.icon} title={s.title}>
                {s.body}
              </Card>
            ))}
          </div>
        </section>

        <section id="how-it-works" className="border-y border-border bg-secondary/40">
          <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
            <h2 className="text-display text-2xl font-semibold tracking-tight sm:text-3xl">
              How it works
            </h2>
            <ol className="mt-10 grid gap-6 md:grid-cols-3">
              {steps.map((s) => (
                <li key={s.n} className="card-surface p-6">
                  <span className="text-display text-sm font-semibold text-accent">{s.n}</span>
                  <h3 className="mt-3 text-base font-semibold">{s.title}</h3>
                  <p className="mt-2 text-sm text-muted-foreground">{s.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-20 text-center sm:px-6">
          <h2 className="text-display text-2xl font-semibold tracking-tight sm:text-4xl">
            Ready to brief your next launch?
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-muted-foreground">
            Sign up and generate a complete campaign in a couple of minutes.
          </p>
          <div className="mt-8 flex justify-center">
            <Button asChild size="lg">
              <Link to={primaryTo}>
                {isAuthenticated ? "Open SnapBrief" : "Start free"}
                <ArrowRight className="size-4" />
              </Link>
            </Button>
          </div>
        </section>
      </main>

      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 py-8 sm:flex-row sm:px-6">
          <Logo />
          <p className="text-sm text-muted-foreground">
            &copy; {new Date().getFullYear()} SnapBrief. All rights reserved.
          </p>
        </div>
      </footer>
    </div>
  );
}

function Card({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <div className="card-surface hover-lift p-6">
      <span className="inline-flex size-10 items-center justify-center rounded-xl bg-secondary text-primary">
        {icon}
      </span>
      <h3 className="mt-4 text-base font-semibold">{title}</h3>
      <p className="mt-2 text-sm text-muted-foreground">{children}</p>
    </div>
  );
}
