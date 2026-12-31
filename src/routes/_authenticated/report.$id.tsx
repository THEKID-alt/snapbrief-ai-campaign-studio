import { AppShell } from "@/components/app/AppShell";
import { DemoNotice } from "@/components/DemoNotice";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/hooks/useAuth";
import { getCampaign } from "@/lib/campaigns.functions";
import { buildReportMarkdown, buildReportSections, reportFilename } from "@/lib/report/report";
import { downloadTextFile } from "@/lib/export";
import { getProfile } from "@/lib/profile.functions";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, Download, Loader2, Printer, Sparkles } from "lucide-react";
import { useMemo } from "react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/report/$id")({
  head: () => ({
    meta: [
      { title: "Campaign report — SnapBrief" },
      {
        name: "description",
        content: "A clean printable report of a SnapBrief marketing campaign.",
      },
      { property: "og:title", content: "Campaign report — SnapBrief" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ReportPage,
});

function ReportPage() {
  const { id } = Route.useParams() as { id: string };
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const fetchCampaign = useServerFn(getCampaign);
  const fetchProfile = useServerFn(getProfile);

  const campaignQuery = useQuery({
    queryKey: ["campaign", id],
    queryFn: () => fetchCampaign({ data: { id } }),
  });
  const profileQuery = useQuery({ queryKey: ["profile"], queryFn: () => fetchProfile({}) });

  const data = campaignQuery.data;
  const campaign = data?.campaign;
  const sections = (data?.sections ?? []) as Array<{
    section_type: string;
    content: unknown;
    is_demo: boolean;
  }>;
  const images = data?.images ?? [];

  const reportSections = useMemo(() => buildReportSections(sections), [sections]);

  const handlePrint = () => {
    window.print();
  };

  const handleDownload = () => {
    if (!campaign) return;
    const markdown = buildReportMarkdown(campaign as any, sections as any);
    downloadTextFile(reportFilename(campaign as any), markdown);
    toast.success("Markdown downloaded");
  };

  return (
    <AppShell email={user?.email ?? null} name={profileQuery.data?.full_name ?? null} hideCreate>
      <style>{`
        @media print {
          .no-print { display: none !important; }
          body { background: white !important; }
          .card-surface { border: none !important; box-shadow: none !important; }
        }
      `}</style>
      <div className="mx-auto w-full max-w-4xl px-4 py-10 sm:px-6">
        <header className="mb-6 flex flex-wrap items-start justify-between gap-4 no-print">
          <div>
            <h1 className="flex items-center gap-2 text-3xl font-semibold tracking-tight">
              <Sparkles className="size-6 text-primary" /> Campaign report
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              A clean, printable summary of one campaign. Use Print for a PDF, or download Markdown.
            </p>
          </div>
          <div className="flex gap-2">
            <Button asChild variant="outline">
              <Link to="/campaigns/$id" params={{ id }}>
                <ArrowLeft className="size-4 mr-2" /> Back to workspace
              </Link>
            </Button>
            <Button variant="outline" onClick={handlePrint} disabled={!campaign}>
              <Printer className="size-4 mr-2" /> Print
            </Button>
            <Button onClick={handleDownload} disabled={!campaign}>
              <Download className="size-4 mr-2" /> Download Markdown
            </Button>
          </div>
        </header>

        {campaignQuery.isLoading ? (
          <div className="space-y-4">
            <Skeleton className="h-12 rounded-xl" />
            <Skeleton className="h-40 rounded-xl" />
            <Skeleton className="h-40 rounded-xl" />
            <Skeleton className="h-40 rounded-xl" />
          </div>
        ) : campaignQuery.isError ? (
          <div className="card-surface p-8 text-center">
            <p className="text-sm text-muted-foreground">
              We couldn't load this campaign. {(campaignQuery.error as Error).message}
            </p>
            <Button variant="outline" onClick={() => campaignQuery.refetch()} className="mt-4">
              <Loader2 className="size-4 mr-2" /> Try again
            </Button>
          </div>
        ) : !campaign ? (
          <div className="card-surface p-8 text-center">
            <p className="text-sm text-muted-foreground">Campaign not found.</p>
          </div>
        ) : (
          <article className="space-y-6">
            {campaign.is_demo && <DemoNotice className="mt-2" />}
            <header className="border-b pb-4">
              <h2 className="text-2xl font-semibold tracking-tight">{campaign.name}</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {(campaign as any).product?.brandName
                  ? `${(campaign as any).product.brandName} · `
                  : ""}
                {(campaign as any).product?.name ?? ""} ·{" "}
                {(campaign as any).objective?.primary ?? ""} ·{" "}
                {(campaign as any).style?.preset ?? ""}
              </p>
              {campaign.generated_at && (
                <p className="mt-1 text-xs text-muted-foreground">
                  Generated {new Date(campaign.generated_at).toLocaleString()}
                </p>
              )}
            </header>

            {reportSections.map((section) => (
              <section
                key={section.type}
                className="card-surface p-5 rounded-xl border border-border"
              >
                <h3 className="mb-2 text-base font-semibold">{section.label}</h3>
                {section.present ? (
                  <div className="prose prose-sm max-w-none whitespace-pre-wrap">
                    {renderSection(section.type, section.content)}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground italic">Not generated yet.</p>
                )}
              </section>
            ))}

            {images.length > 0 && (
              <section className="card-surface p-5 rounded-xl border border-border">
                <h3 className="mb-2 text-base font-semibold">Product images</h3>
                <ul className="text-sm text-muted-foreground space-y-1">
                  {images.map((image: any) => (
                    <li key={image.id}>{image.file_name}</li>
                  ))}
                </ul>
              </section>
            )}
          </article>
        )}
      </div>
    </AppShell>
  );
}

function renderSection(type: string, content: unknown): string {
  switch (type) {
    case "strategy": {
      const c = content as any;
      return [
        `Campaign concept: ${c?.concept ?? ""}`,
        `Target audience: ${c?.audienceSummary ?? ""}`,
        `Core message: ${c?.coreMessage ?? ""}`,
        `USP: ${c?.usp ?? ""}`,
        `Positioning: ${c?.positioning ?? ""}`,
        `Campaign angle: ${c?.angle ?? ""}`,
      ].join("\n\n");
    }
    case "ads": {
      const c = content as any;
      return (c?.variations ?? [])
        .map((v: any, i: number) =>
          [
            `Variation ${i + 1}`,
            `Headline: ${v.headline}`,
            `Primary text: ${v.primaryText}`,
            `Description: ${v.description}`,
            `CTA: ${v.cta}`,
          ].join("\n"),
        )
        .join("\n\n");
    }
    case "social": {
      const c = content as any;
      return (c?.posts ?? [])
        .map((p: any) =>
          [
            p.platform || "Social post",
            p.hook ? `Hook: ${p.hook}` : "",
            p.content,
            p.hashtags ? `Hashtags: ${p.hashtags}` : "",
            p.notes ? `Notes: ${p.notes}` : "",
          ]
            .filter(Boolean)
            .join("\n"),
        )
        .join("\n\n");
    }
    case "email": {
      const c = content as any;
      return [
        `Subject: ${c?.subject ?? ""}`,
        `Preview: ${c?.previewText ?? ""}`,
        c?.body ?? "",
        `CTA: ${c?.cta ?? ""}`,
      ].join("\n\n");
    }
    case "video": {
      const c = content as any;
      return [
        `Duration: ${c?.duration ?? ""}`,
        `Hook: ${c?.hook ?? ""}`,
        `Visual direction: ${c?.visualDescription ?? ""}`,
        "Storyboard:",
        ...(c?.scenes ?? []).map(
          (s: any, i: number) =>
            `${s.timecode || `Scene ${i + 1}`}: ${s.visual} (camera: ${s.camera}; on-screen: ${s.onScreenText}; VO: ${s.voiceover})`,
        ),
        `Music / sound: ${c?.musicDirection ?? ""}`,
        `Final CTA: ${c?.finalCta ?? ""}`,
      ].join("\n");
    }
    case "landing": {
      const c = content as any;
      return [
        `Hero headline: ${c?.heroHeadline ?? ""}`,
        `Hero subheading: ${c?.heroSubheading ?? ""}`,
        `Hero CTA: ${c?.heroCta ?? ""}`,
        `Problem: ${c?.problem ?? ""}`,
        "Benefits:",
        ...(c?.benefits ?? []).map((b: string) => `- ${b}`),
        "Features:",
        ...(c?.features ?? []).map((f: any) => `- ${f.title} — ${f.description}`),
        `Social proof: ${c?.socialProofPlaceholder ?? ""}`,
        "FAQ:",
        ...(c?.faq ?? []).map((f: any) => `Q: ${f.question}\nA: ${f.answer}`),
        `Final CTA: ${c?.finalCta ?? ""}`,
      ].join("\n");
    }
    default:
      return "";
  }
}
