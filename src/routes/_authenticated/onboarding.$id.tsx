import { AppShell } from "@/components/app/AppShell";
import { TextAreaField, TextField } from "@/components/campaign/fields";
import { Bullets, ListEditor } from "@/components/campaign/ListEditor";
import { ImageUploader, type UploadedImage } from "@/components/campaign/ImageUploader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/hooks/useAuth";
import { attachCampaignImages, getCampaign } from "@/lib/campaigns.functions";
import {
  approveCampaignBrief,
  runAngles,
  runCampaignBrief,
  runClarifyingQuestions,
  runPersona,
  runProductIntelligence,
  saveCampaignBrief,
  saveClarifyingAnswers,
  saveProductBasics,
  saveProductIntelligence,
  selectAngle,
} from "@/lib/director.functions";
import {
  anglesSchema,
  campaignBriefDocSchema,
  clarifyingQuestionsSchema,
  personaSchema,
  productIntelligenceSchema,
  type Angles,
  type CampaignBriefDoc,
  type ClarifyingQuestions,
  type Persona,
  type ProductIntelligence,
} from "@/lib/intelligence-schema";
import { getProfile } from "@/lib/profile.functions";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowLeft,
  Brain,
  Check,
  Loader2,
  MessageCircleQuestion,
  Rocket,
  Sparkles,
  Target,
  Users,
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/onboarding/$id")({
  head: () => ({
    meta: [
      { title: "Smart product onboarding — SnapBrief" },
      {
        name: "description",
        content:
          "Let SnapBrief understand your product, ask only the questions it needs, and build an approved campaign brief.",
      },
      { property: "og:title", content: "SnapBrief smart onboarding" },
      {
        property: "og:description",
        content: "Product intelligence, persona and campaign brief in one flow.",
      },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: OnboardingPage,
});

function OnboardingPage() {
  const { id } = Route.useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const fetchCampaign = useServerFn(getCampaign);
  const fetchProfile = useServerFn(getProfile);
  const saveBasics = useServerFn(saveProductBasics);
  const attach = useServerFn(attachCampaignImages);
  const runIntel = useServerFn(runProductIntelligence);
  const saveIntel = useServerFn(saveProductIntelligence);
  const runQuestions = useServerFn(runClarifyingQuestions);
  const saveAnswers = useServerFn(saveClarifyingAnswers);
  const runPersonaFn = useServerFn(runPersona);
  const runBrief = useServerFn(runCampaignBrief);
  const saveBrief = useServerFn(saveCampaignBrief);
  const approveBrief = useServerFn(approveCampaignBrief);
  const runAnglesFn = useServerFn(runAngles);
  const pickAngle = useServerFn(selectAngle);

  const campaignQuery = useQuery({
    queryKey: ["campaign", id],
    queryFn: () => fetchCampaign({ data: { id } }),
  });
  const profileQuery = useQuery({ queryKey: ["profile"], queryFn: () => fetchProfile({}) });
  const campaign = campaignQuery.data?.campaign;

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ["campaign", id] });
    await queryClient.invalidateQueries({ queryKey: ["next-steps", id] });
  };

  // ---- local drafts, hydrated from server state ------------------------------
  const [basics, setBasics] = useState({ name: "", description: "", productUrl: "" });
  const [images, setImages] = useState<UploadedImage[]>([]);
  const [intel, setIntel] = useState<ProductIntelligence | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [brief, setBrief] = useState<CampaignBriefDoc | null>(null);

  useEffect(() => {
    if (!campaign) return;
    const product = (campaign.product ?? {}) as Record<string, unknown>;
    setBasics({
      name: campaign.name ?? "",
      description: typeof product["description"] === "string" ? product["description"] : "",
      productUrl: campaign.product_url ?? "",
    });
    const parsedIntel = productIntelligenceSchema.safeParse(campaign.intelligence);
    setIntel(parsedIntel.success ? parsedIntel.data : null);
    setAnswers((campaign.answers ?? {}) as Record<string, string>);
    const parsedBrief = campaignBriefDocSchema.safeParse(campaign.brief);
    setBrief(parsedBrief.success ? parsedBrief.data : null);
  }, [campaignQuery.dataUpdatedAt, campaign]);

  const questions: ClarifyingQuestions | null = (() => {
    const parsed = clarifyingQuestionsSchema.safeParse(campaign?.clarifications);
    return parsed.success ? parsed.data : null;
  })();
  const persona: Persona | null = (() => {
    const parsed = personaSchema.safeParse(campaign?.persona);
    return parsed.success ? parsed.data : null;
  })();
  const angles: Angles | null = (() => {
    const parsed = anglesSchema.safeParse(campaign?.angles);
    return parsed.success ? parsed.data : null;
  })();

  const fail = (label: string) => (error: Error) =>
    toast.error(label, { description: error.message });

  const basicsMutation = useMutation({
    mutationFn: async () => {
      await saveBasics({ data: { id, ...basics } });
      if (images.length) {
        await attach({
          data: {
            campaignId: id,
            images: images.map(({ storage_path, file_name, content_type, size_bytes }) => ({
              storage_path,
              file_name,
              content_type,
              size_bytes,
            })),
          },
        });
        setImages([]);
      }
    },
    onSuccess: async () => {
      await refresh();
      toast.success("Product details saved");
    },
    onError: fail("Could not save product details"),
  });

  const intelMutation = useMutation({
    mutationFn: () => runIntel({ data: { id } }),
    onSuccess: async (result) => {
      await refresh();
      toast.success("Product understood", {
        description: `${result.imagesAnalysed} product image(s) analysed.`,
      });
    },
    onError: fail("Product intelligence failed"),
  });

  const saveIntelMutation = useMutation({
    mutationFn: () => saveIntel({ data: { id, intelligence: intel } }),
    onSuccess: async () => {
      await refresh();
      toast.success("Your corrections are saved");
    },
    onError: fail("Could not save"),
  });

  const questionsMutation = useMutation({
    mutationFn: () => runQuestions({ data: { id } }),
    onSuccess: async (result) => {
      await refresh();
      toast.success(
        result.needsMoreInfo
          ? `${result.questions.length} question(s) to answer`
          : "No extra questions needed",
      );
    },
    onError: fail("Could not prepare questions"),
  });

  const answersMutation = useMutation({
    mutationFn: () => saveAnswers({ data: { id, answers } }),
    onSuccess: async () => {
      await refresh();
      toast.success("Answers saved");
    },
    onError: fail("Could not save answers"),
  });

  const personaMutation = useMutation({
    mutationFn: () => runPersonaFn({ data: { id } }),
    onSuccess: async () => {
      await refresh();
      toast.success("Audience hypothesis generated");
    },
    onError: fail("Persona generation failed"),
  });

  const briefMutation = useMutation({
    mutationFn: () => runBrief({ data: { id } }),
    onSuccess: async () => {
      await refresh();
      toast.success("Campaign brief ready");
    },
    onError: fail("Brief generation failed"),
  });

  const saveBriefMutation = useMutation({
    mutationFn: () => saveBrief({ data: { id, brief } }),
    onSuccess: async () => {
      await refresh();
      toast.success("Brief saved");
    },
    onError: fail("Could not save brief"),
  });

  const approveMutation = useMutation({
    mutationFn: async () => {
      if (brief) await saveBrief({ data: { id, brief } });
      await approveBrief({ data: { id } });
    },
    onSuccess: async () => {
      await refresh();
      toast.success("Brief approved — let's create");
      await navigate({ to: "/campaigns/$id", params: { id } });
    },
    onError: fail("Could not approve brief"),
  });

  const anglesMutation = useMutation({
    mutationFn: () => runAnglesFn({ data: { id } }),
    onSuccess: async () => {
      await refresh();
      toast.success("Marketing angles ready");
    },
    onError: fail("Could not find angles"),
  });

  const selectAngleMutation = useMutation({
    mutationFn: (angle: string) => pickAngle({ data: { id, angle } }),
    onSuccess: async () => {
      await refresh();
      toast.success("Angle locked in");
    },
    onError: fail("Could not select angle"),
  });

  if (campaignQuery.isLoading) {
    return (
      <AppShell email={user?.email ?? null} name={profileQuery.data?.full_name ?? null}>
        <div className="space-y-4">
          <Skeleton className="h-10 w-72 rounded-lg" />
          <Skeleton className="h-40 rounded-2xl" />
          <Skeleton className="h-40 rounded-2xl" />
        </div>
      </AppShell>
    );
  }

  if (campaignQuery.isError || !campaign) {
    return (
      <AppShell email={user?.email ?? null} name={profileQuery.data?.full_name ?? null}>
        <div className="mx-auto max-w-xl py-16 text-center">
          <h1 className="text-xl font-semibold">Campaign unavailable</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {(campaignQuery.error as Error | undefined)?.message ??
              "We couldn't load this campaign."}
          </p>
          <Button asChild className="mt-6" variant="outline">
            <Link to="/dashboard">Back to dashboard</Link>
          </Button>
        </div>
      </AppShell>
    );
  }

  const setIntelField = <K extends keyof ProductIntelligence>(
    key: K,
    value: ProductIntelligence[K],
  ) => setIntel((prev) => (prev ? { ...prev, [key]: value } : prev));
  const setBriefField = <K extends keyof CampaignBriefDoc>(key: K, value: CampaignBriefDoc[K]) =>
    setBrief((prev) => (prev ? { ...prev, [key]: value } : prev));

  return (
    <AppShell email={user?.email ?? null} name={profileQuery.data?.full_name ?? null} hideCreate>
      <Button asChild variant="ghost" size="sm" className="-ml-2">
        <Link to="/campaigns/$id" params={{ id }}>
          <ArrowLeft className="size-4" /> Campaign workspace
        </Link>
      </Button>

      <header className="mt-4">
        <h1 className="text-3xl font-semibold tracking-tight">Smart product onboarding</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          SnapBrief studies your product, asks only what it genuinely needs, then writes the brief
          you approve before any campaign production starts.
        </p>
      </header>

      <div className="mt-8 space-y-6">
        {/* 1 — product basics */}
        <Panel
          id="product"
          step="1"
          icon={<Sparkles className="size-4" />}
          title="Your product"
          description="Name, a short description, images and an optional product URL. That's all we need to start."
        >
          <div className="space-y-4">
            <TextField
              label="Product name"
              id="ob-name"
              value={basics.name}
              onChange={(value) => setBasics((prev) => ({ ...prev, name: value }))}
              required
            />
            <TextAreaField
              label="What is it?"
              id="ob-description"
              rows={4}
              value={basics.description}
              onChange={(value) => setBasics((prev) => ({ ...prev, description: value }))}
              required
              hint="Plain language is fine — SnapBrief fills in the marketing thinking."
            />
            <TextField
              label="Product URL (optional)"
              id="ob-url"
              value={basics.productUrl}
              onChange={(value) => setBasics((prev) => ({ ...prev, productUrl: value }))}
              placeholder="https://"
            />
            <div className="space-y-2">
              <span className="text-sm font-medium">Add product images</span>
              <p className="text-xs text-muted-foreground">
                {campaignQuery.data?.images.length ?? 0} image(s) already attached. New uploads are
                analysed on the next intelligence run.
              </p>
              {user?.id && <ImageUploader userId={user.id} value={images} onChange={setImages} />}
            </div>
            <Button onClick={() => basicsMutation.mutate()} disabled={basicsMutation.isPending}>
              {basicsMutation.isPending && <Loader2 className="size-4 animate-spin" />}
              Save product details
            </Button>
          </div>
        </Panel>

        {/* 2 — product intelligence */}
        <Panel
          id="intelligence"
          step="2"
          icon={<Brain className="size-4" />}
          title="Here's what I understood"
          description="Read it, correct anything that's wrong, then approve. Everything later is built on this."
          action={
            <Button
              size="sm"
              variant={intel ? "outline" : "default"}
              onClick={() => intelMutation.mutate()}
              disabled={intelMutation.isPending}
            >
              {intelMutation.isPending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Brain className="size-4" />
              )}
              {intel ? "Re-run" : "Understand my product"}
            </Button>
          }
        >
          {intelMutation.isPending && !intel ? (
            <Skeleton className="h-32 rounded-lg" />
          ) : !intel ? (
            <Empty text="Run product intelligence to see SnapBrief's understanding of your product." />
          ) : (
            <div className="space-y-4">
              <TextAreaField
                label="Summary"
                id="intel-summary"
                rows={3}
                value={intel.summary}
                onChange={(value) => setIntelField("summary", value)}
              />
              <div className="grid gap-4 sm:grid-cols-2">
                <TextField
                  label="Category"
                  id="intel-category"
                  value={intel.category}
                  onChange={(value) => setIntelField("category", value)}
                />
                <TextField
                  label="Appearance"
                  id="intel-appearance"
                  value={intel.appearance}
                  onChange={(value) => setIntelField("appearance", value)}
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <ListEditor
                  label="Features"
                  id="intel-features"
                  value={intel.features}
                  onChange={(value) => setIntelField("features", value)}
                />
                <ListEditor
                  label="Benefits"
                  id="intel-benefits"
                  value={intel.benefits}
                  onChange={(value) => setIntelField("benefits", value)}
                />
                <ListEditor
                  label="Likely audience"
                  id="intel-audience"
                  value={intel.likelyAudience}
                  onChange={(value) => setIntelField("likelyAudience", value)}
                />
                <ListEditor
                  label="Differentiators"
                  id="intel-diff"
                  value={intel.differentiators}
                  onChange={(value) => setIntelField("differentiators", value)}
                />
                <ListEditor
                  label="Likely objections"
                  id="intel-objections"
                  value={intel.objections}
                  onChange={(value) => setIntelField("objections", value)}
                />
                <ListEditor
                  label="Opportunities"
                  id="intel-opps"
                  value={intel.opportunities}
                  onChange={(value) => setIntelField("opportunities", value)}
                />
              </div>
              {intel.uncertainties.length > 0 && (
                <div className="rounded-lg border border-accent/30 bg-accent/10 p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide">
                    SnapBrief is unsure about
                  </p>
                  <div className="mt-2">
                    <Bullets items={intel.uncertainties} />
                  </div>
                </div>
              )}
              <Button
                onClick={() => saveIntelMutation.mutate()}
                disabled={saveIntelMutation.isPending}
              >
                {saveIntelMutation.isPending ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Check className="size-4" />
                )}
                Approve understanding
              </Button>
            </div>
          )}
        </Panel>

        {/* 3 — clarifying questions */}
        <Panel
          id="questions"
          step="3"
          icon={<MessageCircleQuestion className="size-4" />}
          title="Only the questions we actually need"
          description="SnapBrief asks nothing it can already infer from your product."
          action={
            <Button
              size="sm"
              variant="outline"
              onClick={() => questionsMutation.mutate()}
              disabled={questionsMutation.isPending || !intel}
            >
              {questionsMutation.isPending && <Loader2 className="size-4 animate-spin" />}
              {questions ? "Re-check" : "Ask me what's missing"}
            </Button>
          }
        >
          {!intel ? (
            <Empty text="Run product intelligence first." />
          ) : !questions ? (
            <Empty text="No questions prepared yet." />
          ) : !questions.needsMoreInfo || questions.questions.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              SnapBrief has everything it needs — no clarifying questions.
            </p>
          ) : (
            <div className="space-y-4">
              {questions.questions.map((question) => (
                <div key={question.id} className="space-y-2">
                  <label htmlFor={`q-${question.id}`} className="block text-sm font-medium">
                    {question.question}
                  </label>
                  {question.why && (
                    <p className="text-xs text-muted-foreground">Why: {question.why}</p>
                  )}
                  {question.options.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {question.options.map((option) => (
                        <Button
                          key={option}
                          type="button"
                          size="sm"
                          variant={answers[question.id] === option ? "default" : "outline"}
                          onClick={() => setAnswers((prev) => ({ ...prev, [question.id]: option }))}
                        >
                          {option}
                        </Button>
                      ))}
                    </div>
                  )}
                  <Textarea
                    id={`q-${question.id}`}
                    rows={2}
                    value={answers[question.id] ?? ""}
                    onChange={(event) =>
                      setAnswers((prev) => ({ ...prev, [question.id]: event.target.value }))
                    }
                  />
                </div>
              ))}
              <Button onClick={() => answersMutation.mutate()} disabled={answersMutation.isPending}>
                {answersMutation.isPending && <Loader2 className="size-4 animate-spin" />}
                Save answers
              </Button>
            </div>
          )}
        </Panel>

        {/* 4 — persona */}
        <Panel
          id="persona"
          step="4"
          icon={<Users className="size-4" />}
          title="Audience hypothesis"
          description="An AI-generated persona — a hypothesis to steer copy, not verified customer research."
          action={
            <Button
              size="sm"
              variant={persona ? "outline" : "default"}
              onClick={() => personaMutation.mutate()}
              disabled={personaMutation.isPending || !intel}
            >
              {personaMutation.isPending && <Loader2 className="size-4 animate-spin" />}
              {persona ? "Regenerate" : "Generate persona"}
            </Button>
          }
        >
          {!persona ? (
            <Empty text="No persona yet. Generate one once your product is understood." />
          ) : (
            <div className="space-y-4">
              <Badge
                variant="outline"
                className="border-accent/40 bg-accent/10 text-accent-foreground"
              >
                AI hypothesis — not verified research
              </Badge>
              <div>
                <h3 className="text-lg font-semibold">{persona.name}</h3>
                <p className="text-sm text-muted-foreground">{persona.demographics}</p>
                <p className="mt-1 text-sm">{persona.lifestyle}</p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Facts title="Goals" items={persona.goals} />
                <Facts title="Problems" items={persona.problems} />
                <Facts title="Motivations" items={persona.motivations} />
                <Facts title="Buying triggers" items={persona.buyingTriggers} />
                <Facts title="Objections" items={persona.objections} />
                <Facts title="Where they spend time" items={persona.whereTheySpendTime} />
              </div>
            </div>
          )}
        </Panel>

        {/* 5 — campaign brief */}
        <Panel
          id="brief"
          step="5"
          icon={<Target className="size-4" />}
          title="Campaign brief"
          description="Edit anything, then approve to unlock production."
          action={
            <Button
              size="sm"
              variant={brief ? "outline" : "default"}
              onClick={() => briefMutation.mutate()}
              disabled={briefMutation.isPending}
            >
              {briefMutation.isPending && <Loader2 className="size-4 animate-spin" />}
              {brief ? "Regenerate brief" : "Build my brief"}
            </Button>
          }
        >
          {!brief ? (
            <Empty text="No brief yet. Build one to lock the concept, positioning, message and CTA." />
          ) : (
            <div className="space-y-4">
              {campaign.brief_approved_at && (
                <Badge className="bg-success/15 text-success" variant="outline">
                  Approved {new Date(campaign.brief_approved_at).toLocaleDateString()}
                </Badge>
              )}
              <TextAreaField
                label="Campaign concept"
                id="brief-concept"
                rows={3}
                value={brief.concept}
                onChange={(value) => setBriefField("concept", value)}
              />
              <div className="grid gap-4 sm:grid-cols-2">
                <TextAreaField
                  label="Target audience"
                  id="brief-audience"
                  rows={3}
                  value={brief.targetAudience}
                  onChange={(value) => setBriefField("targetAudience", value)}
                />
                <TextAreaField
                  label="Positioning"
                  id="brief-positioning"
                  rows={3}
                  value={brief.positioning}
                  onChange={(value) => setBriefField("positioning", value)}
                />
                <TextAreaField
                  label="Core message"
                  id="brief-core"
                  rows={3}
                  value={brief.coreMessage}
                  onChange={(value) => setBriefField("coreMessage", value)}
                />
                <TextAreaField
                  label="USP"
                  id="brief-usp"
                  rows={3}
                  value={brief.usp}
                  onChange={(value) => setBriefField("usp", value)}
                />
                <TextField
                  label="Angle"
                  id="brief-angle"
                  value={brief.angle}
                  onChange={(value) => setBriefField("angle", value)}
                />
                <TextField
                  label="Tone"
                  id="brief-tone"
                  value={brief.tone}
                  onChange={(value) => setBriefField("tone", value)}
                />
                <TextAreaField
                  label="Creative direction"
                  id="brief-creative"
                  rows={3}
                  value={brief.creativeDirection}
                  onChange={(value) => setBriefField("creativeDirection", value)}
                />
                <TextField
                  label="Call to action"
                  id="brief-cta"
                  value={brief.cta}
                  onChange={(value) => setBriefField("cta", value)}
                />
                <ListEditor
                  label="Recommended channels"
                  id="brief-channels"
                  value={brief.recommendedChannels}
                  onChange={(value) => setBriefField("recommendedChannels", value)}
                />
                <ListEditor
                  label="Recommended assets"
                  id="brief-assets"
                  value={brief.recommendedAssets}
                  onChange={(value) => setBriefField("recommendedAssets", value)}
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  onClick={() => saveBriefMutation.mutate()}
                  disabled={saveBriefMutation.isPending}
                >
                  {saveBriefMutation.isPending && <Loader2 className="size-4 animate-spin" />}
                  Save brief
                </Button>
                <Button
                  size="lg"
                  onClick={() => approveMutation.mutate()}
                  disabled={approveMutation.isPending}
                >
                  {approveMutation.isPending ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Rocket className="size-4" />
                  )}
                  START CREATING
                </Button>
              </div>
            </div>
          )}
        </Panel>

        {/* 6 — angles */}
        <Panel
          id="angles"
          step="6"
          icon={<Target className="size-4" />}
          title="Find my best marketing angle"
          description="Compare real strategic options and lock the one you want the campaign built around."
          action={
            <Button
              size="sm"
              variant={angles ? "outline" : "default"}
              onClick={() => anglesMutation.mutate()}
              disabled={anglesMutation.isPending}
            >
              {anglesMutation.isPending && <Loader2 className="size-4 animate-spin" />}
              {angles ? "Find new angles" : "Find my angles"}
            </Button>
          }
        >
          {!angles ? (
            <Empty text="No angles generated yet." />
          ) : (
            <div className="space-y-4">
              {angles.why && (
                <p className="rounded-lg bg-secondary p-3 text-sm">
                  <span className="font-semibold">Recommended: {angles.recommended}.</span>{" "}
                  {angles.why}
                </p>
              )}
              <div className="grid gap-3 sm:grid-cols-2">
                {angles.angles.map((angle) => {
                  const selected = campaign.selected_angle === angle.title;
                  return (
                    <div
                      key={angle.title}
                      className={
                        selected
                          ? "rounded-xl border border-primary bg-secondary p-4"
                          : "rounded-xl border border-border bg-card p-4"
                      }
                    >
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-sm font-semibold">{angle.title}</h3>
                        {angles.recommended === angle.title && (
                          <Badge variant="outline" className="border-primary/40">
                            Recommended
                          </Badge>
                        )}
                      </div>
                      <p className="mt-2 text-xs text-muted-foreground">{angle.rationale}</p>
                      {angle.headlineExample && (
                        <p className="mt-2 text-sm font-medium">“{angle.headlineExample}”</p>
                      )}
                      {angle.bestFor && (
                        <p className="mt-2 text-xs text-muted-foreground">
                          Best for: {angle.bestFor}
                        </p>
                      )}
                      <div className="mt-3 flex items-center justify-between gap-2">
                        <span className="text-xs text-muted-foreground">
                          Strength {angle.strength}/100
                        </span>
                        <Button
                          size="sm"
                          variant={selected ? "secondary" : "outline"}
                          onClick={() => selectAngleMutation.mutate(angle.title)}
                          disabled={selectAngleMutation.isPending}
                        >
                          {selected ? (
                            <>
                              <Check className="size-4" /> Selected
                            </>
                          ) : (
                            "Use this angle"
                          )}
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </Panel>
      </div>

      <div className="mt-8 flex flex-wrap gap-2">
        <Button asChild variant="outline">
          <Link to="/campaigns/$id" params={{ id }}>
            Go to campaign workspace
          </Link>
        </Button>
        <Button asChild variant="ghost">
          <Link to="/studio/$id" params={{ id }}>
            Open Creative Studio
          </Link>
        </Button>
      </div>
    </AppShell>
  );
}

function Panel({
  id,
  step,
  icon,
  title,
  description,
  action,
  children,
}: {
  id: string;
  step: string;
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section id={id} className="card-surface scroll-mt-24 p-6" aria-labelledby={`${id}-title`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-secondary text-sm font-semibold">
            {step}
          </span>
          <div>
            <h2 id={`${id}-title`} className="flex items-center gap-2 text-lg font-semibold">
              {icon}
              {title}
            </h2>
            <p className="mt-1 max-w-xl text-sm text-muted-foreground">{description}</p>
          </div>
        </div>
        {action}
      </div>
      <div className="mt-5">{children}</div>
    </section>
  );
}

function Empty({ text }: { text: string }) {
  return (
    <p className="rounded-lg border border-dashed border-border p-5 text-center text-sm text-muted-foreground">
      {text}
    </p>
  );
}

function Facts({ title, items }: { title: string; items: string[] }) {
  return (
    <div className="rounded-lg bg-secondary p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{title}</p>
      <div className="mt-2">
        <Bullets items={items} />
      </div>
    </div>
  );
}
