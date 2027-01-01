import { AppShell } from "@/components/app/AppShell";
import { OptionGrid, TextAreaField, TextField } from "@/components/campaign/fields";
import { ImageUploader, type UploadedImage } from "@/components/campaign/ImageUploader";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import {
  getReviewValidationIssues,
  STEPS,
  type ReviewValidationIssue,
} from "@/lib/campaign-review";
import {
  campaignBriefSchema,
  emptyBrief,
  OBJECTIVES,
  STYLES,
  BRAND_TONES,
  type CampaignBrief,
} from "@/lib/campaign-schema";
import {
  attachCampaignImages,
  createCampaign,
  generateCampaignContent,
  updateCampaignBrief,
} from "@/lib/campaigns.functions";
import { getProviderStatus } from "@/lib/director.functions";
import { getBrandKit, getProfile } from "@/lib/profile.functions";
import { getBusinessTwin } from "@/lib/business-twin.functions";
import {
  applyBusinessTwinPrefill,
  formatTwinPrefillNotice,
  getBusinessTwinCoreOffers,
  type TwinPrefillField,
} from "@/lib/business-twin-prefill";
import { shouldIncludeBrandKit, shouldIncludeBusinessTwin } from "@/lib/brand-match";
import { cn } from "@/lib/utils";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useBlocker, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Loader2,
  RefreshCw,
  Save,
  Sparkles,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/campaigns/new")({
  head: () => ({
    meta: [
      { title: "New campaign — SnapBrief" },
      {
        name: "description",
        content:
          "Describe your product and SnapBrief generates a complete multi-channel marketing campaign.",
      },
      { property: "og:title", content: "New SnapBrief campaign" },
      {
        property: "og:description",
        content: "Generate a full marketing campaign from one product brief.",
      },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: NewCampaign,
});

function NewCampaign() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [step, setStep] = useState(0);
  const [brief, setBrief] = useState<CampaignBrief>(emptyBrief());
  const [images, setImages] = useState<UploadedImage[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [createdId, setCreatedId] = useState<string | null>(null);
  const [attachedPaths, setAttachedPaths] = useState<string[]>([]);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [showReviewIssues, setShowReviewIssues] = useState(false);
  const [twinPrefilledFields, setTwinPrefilledFields] = useState<TwinPrefillField[]>([]);
  const touchedFieldsRef = useRef<Set<TwinPrefillField>>(new Set());
  const twinAppliedRef = useRef(false);
  const allowLeaveRef = useRef(false);

  const reviewIssues = showReviewIssues ? getReviewValidationIssues(brief) : [];

  const hasUnsavedInput =
    brief.name.trim().length > 0 ||
    brief.product.name.trim().length > 0 ||
    brief.product.description.trim().length > 0 ||
    brief.product.benefits.trim().length > 0 ||
    images.length > 0;

  const navigationBlocker = useBlocker({
    shouldBlockFn: () => !allowLeaveRef.current && hasUnsavedInput,
    enableBeforeUnload: () => !allowLeaveRef.current && hasUnsavedInput,
    withResolver: true,
  });

  const fetchProfile = useServerFn(getProfile);
  const fetchBrandKit = useServerFn(getBrandKit);
  const fetchBusinessTwin = useServerFn(getBusinessTwin);
  const fetchProviders = useServerFn(getProviderStatus);
  const create = useServerFn(createCampaign);
  const updateBrief = useServerFn(updateCampaignBrief);
  const attach = useServerFn(attachCampaignImages);
  const generate = useServerFn(generateCampaignContent);

  const profileQuery = useQuery({ queryKey: ["profile"], queryFn: () => fetchProfile({}) });
  const brandKitQuery = useQuery({
    queryKey: ["brand-kit"],
    queryFn: () => fetchBrandKit({}),
  });
  const businessTwinQuery = useQuery({
    queryKey: ["business-twin"],
    queryFn: () => fetchBusinessTwin({}),
  });
  const providerQuery = useQuery({ queryKey: ["providers"], queryFn: () => fetchProviders({}) });
  const aiProvider = providerQuery.data?.find((p) => p.id === "gemini");
  const aiConfigured = aiProvider?.configured ?? true;

  const excludedBrandKit = brandKitQuery.data
    ? !shouldIncludeBrandKit(brief.product.brandName, brandKitQuery.data.brandName)
    : false;
  const excludedBusinessTwin =
    businessTwinQuery.data?.persisted === true &&
    businessTwinQuery.data.twin !== null &&
    !shouldIncludeBusinessTwin(
      brief.product.brandName,
      businessTwinQuery.data.twin.businessProfile.businessName,
    );
  const excludedLabels: string[] = [];
  if (excludedBusinessTwin) excludedLabels.push("Business Twin");
  if (excludedBrandKit) excludedLabels.push("Brand Kit");
  const brandNotice =
    excludedLabels.length === 1
      ? `Your saved ${excludedLabels[0]} is for a different brand and will be left out of this campaign.`
      : excludedLabels.length > 1
        ? `Your saved ${excludedLabels.join(" and ")} are for a different brand and will be left out of this campaign.`
        : null;

  // Prefill brand defaults once the profile loads.
  useEffect(() => {
    const profile = profileQuery.data;
    if (!profile) return;
    setBrief((prev) =>
      prev.product.brandName || prev.product.brandTone || prev.product.targetAudience
        ? prev
        : {
            ...prev,
            product: {
              ...prev.product,
              brandName: profile.brand_name ?? "",
              brandTone: profile.default_brand_tone ?? "",
              targetAudience: profile.default_target_audience ?? "",
            },
          },
    );
  }, [profileQuery.data]);

  // Prefill empty brandName, category, and targetAudience from the saved Business Twin
  // once profile/Brand Kit defaults have had a chance to populate.
  useEffect(() => {
    if (twinAppliedRef.current) return;
    if (profileQuery.isLoading || brandKitQuery.isLoading) return;
    if (businessTwinQuery.data?.persisted !== true || !businessTwinQuery.data.twin) return;

    const result = applyBusinessTwinPrefill({
      brief,
      twin: businessTwinQuery.data.twin,
      persisted: true,
      touchedFields: touchedFieldsRef.current,
    });
    twinAppliedRef.current = true;
    if (result.prefilledFields.length > 0) {
      setBrief(result.brief);
      setTwinPrefilledFields(result.prefilledFields);
    }
  }, [
    brief,
    profileQuery.isLoading,
    brandKitQuery.isLoading,
    businessTwinQuery.data,
  ]);

  const setProduct = (key: keyof CampaignBrief["product"]) => (value: string) => {
    if (key === "brandName" || key === "category" || key === "targetAudience") {
      touchedFieldsRef.current.add(key);
    }
    setBrief((prev) => ({ ...prev, product: { ...prev.product, [key]: value } }));
  };

  const coreOffers = getBusinessTwinCoreOffers({
    campaignBrandName: brief.product.brandName,
    twin: businessTwinQuery.data?.twin,
    persisted: businessTwinQuery.data?.persisted === true,
  });
  const activeTwinNotice = excludedBusinessTwin
    ? null
    : formatTwinPrefillNotice(twinPrefilledFields);
  const setAudience = (key: keyof CampaignBrief["audience"]) => (value: string) =>
    setBrief((prev) => ({ ...prev, audience: { ...prev.audience, [key]: value } }));

  const validateStep = () => {
    const next: Record<string, string> = {};
    if (step === 0) {
      if (brief.product.name.trim().length < 2) next["productName"] = "Product name is required";
      if (brief.product.description.trim().length < 20)
        next["description"] = "Add at least a sentence or two (20+ characters)";
      if (brief.product.benefits.trim().length < 3) next["benefits"] = "List the main benefits";
      if (brief.product.targetAudience.trim().length < 3)
        next["targetAudience"] = "Describe who this is for";
    }
    if (step === 1 && !brief.objective.primary) next["objective"] = "Pick an objective";
    if (step === 3 && !brief.style.preset) next["style"] = "Pick a style";
    for (const issue of getReviewValidationIssues(brief)) {
      if (issue.stepIndex === step && !next[issue.errorKey]) {
        next[issue.errorKey] = issue.message;
      }
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const jumpToIssueStep = (targetStep: number) => {
    if (targetStep === 4) {
      const nameIssue = reviewIssues.find((issue) => issue.path === "name");
      if (nameIssue) {
        setErrors((prev) => ({ ...prev, campaignName: nameIssue.message }));
      }
      document.getElementById("campaign-name")?.focus();
      return;
    }
    const stepErrors: Record<string, string> = {};
    for (const issue of reviewIssues) {
      if (issue.stepIndex === targetStep && issue.errorKey) {
        stepErrors[issue.errorKey] = issue.message;
      }
    }
    setErrors(stepErrors);
    setStep(targetStep);
  };

  const persistDraftCampaign = async (): Promise<string | null> => {
    const name = brief.name.trim() || brief.product.name.trim();
    const parsed = campaignBriefSchema.safeParse({ ...brief, name });
    if (!parsed.success) {
      const issues = getReviewValidationIssues(brief);
      setShowReviewIssues(true);
      const nameIssue = issues.find((issue) => issue.path === "name");
      if (nameIssue) {
        setErrors((prev) => ({ ...prev, campaignName: nameIssue.message }));
      }
      toast.error("Some details are missing", {
        description: issues.map((issue) => `${issue.label}: ${issue.message}`).join(" • "),
      });
      return null;
    }
    setShowReviewIssues(false);
    setErrors({});
    let id = createdId;
    if (id) {
      await updateBrief({ data: { id, brief: parsed.data } });
    } else {
      id = (await create({ data: { brief: parsed.data } })).id;
      setCreatedId(id);
    }
    const newImages = images.filter((img) => !attachedPaths.includes(img.storage_path));
    if (newImages.length) {
      await attach({
        data: {
          campaignId: id,
          images: newImages.map(({ storage_path, file_name, content_type, size_bytes }) => ({
            storage_path,
            file_name,
            content_type,
            size_bytes,
          })),
        },
      });
      setAttachedPaths((prev) => [...prev, ...newImages.map((img) => img.storage_path)]);
    }
    return id;
  };

  const handleSaveDraft = async () => {
    setSavingDraft(true);
    setSubmitError(null);
    try {
      const id = await persistDraftCampaign();
      if (!id) return;
      await queryClient.invalidateQueries({ queryKey: ["campaigns"] });
      toast.success("Campaign draft saved", {
        description: "You can generate or finish it anytime from your workspace.",
      });
      allowLeaveRef.current = true;
      await navigate({ to: "/campaigns/$id", params: { id } });
    } catch (error) {
      setSubmitError((error as Error).message);
      toast.error("Could not save draft", { description: (error as Error).message });
    } finally {
      setSavingDraft(false);
    }
  };

  const handleGenerate = async () => {
    setBusy(true);
    setSubmitError(null);
    try {
      const id = await persistDraftCampaign();
      if (!id) return;
      const result = await generate({ data: { id } });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["campaigns"] }),
        queryClient.invalidateQueries({ queryKey: ["profile"] }),
      ]);
      toast.success("Campaign generated", {
        description: result.isDemo ? "Demo content — connect AI to generate live copy." : undefined,
      });
      allowLeaveRef.current = true;
      await navigate({ to: "/campaigns/$id", params: { id } });
    } catch (error) {
      const message = (error as Error).message;
      setSubmitError(message);
      toast.error("Campaign could not finish", {
        description: `${message} Any saved draft is available from your dashboard; retrying here will not create another campaign.`,
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppShell email={user?.email ?? null} name={profileQuery.data?.full_name ?? null} hideCreate>
      <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6">
        <h1 className="text-3xl font-semibold tracking-tight">New campaign</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Five quick steps. SnapBrief writes strategy, ads, social, email, video and landing copy.
        </p>
        {brandNotice && (
          <div
            role="status"
            className="mt-4 flex items-start gap-3 rounded-xl border border-accent/50 bg-accent/10 p-4 text-sm"
          >
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-accent-foreground" />
            <p className="text-foreground/90">{brandNotice}</p>
          </div>
        )}

        <ol className="mt-8 flex flex-wrap gap-2" aria-label="Progress">
          {STEPS.map((label, index) => (
            <li
              key={label}
              className={cn(
                "rounded-full border px-3 py-1.5 text-xs font-semibold",
                index === step
                  ? "border-primary bg-primary text-primary-foreground"
                  : index < step
                    ? "border-success/40 bg-success/10 text-success"
                    : "border-border bg-card text-muted-foreground",
              )}
            >
              {index + 1}. {label}
            </li>
          ))}
        </ol>

        <div className="card-surface mt-6 space-y-5 p-6">
          {step === 0 && (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1">
                  <TextField
                    label="Product or service name"
                    id="product-name"
                    required
                    value={brief.product.name}
                    onChange={setProduct("name")}
                    error={errors["productName"]}
                    placeholder="Aurora Sleep Tea"
                  />
                  <CharCount value={brief.product.name} max={120} />
                </div>
                <div className="space-y-1">
                  <TextField
                    label="Brand name"
                    id="brand-name"
                    value={brief.product.brandName}
                    onChange={setProduct("brandName")}
                    error={errors["brandName"]}
                    placeholder="Aurora Botanicals"
                    hint="Prefilled from your Brand Kit when available."
                  />
                  <CharCount value={brief.product.brandName} max={120} />
                </div>
              </div>
              {coreOffers.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs font-medium text-muted-foreground">
                    Saved core offers from your Business Twin (click to use):
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {coreOffers.map((offer) => {
                      const selected = brief.product.name === offer;
                      return (
                        <button
                          key={offer}
                          type="button"
                          onClick={() => setProduct("name")(offer)}
                          className={cn(
                            "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                            selected
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-border bg-secondary/60 text-secondary-foreground hover:bg-secondary",
                          )}
                        >
                          {offer}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
              <div className="space-y-1">
                <TextAreaField
                  label="What is it?"
                  id="product-description"
                  required
                  rows={5}
                  value={brief.product.description}
                  onChange={setProduct("description")}
                  error={errors["description"]}
                  hint="The more specific you are, the better the campaign."
                />
                <CharCount value={brief.product.description} max={4000} />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1">
                  <TextField
                    label="Category"
                    id="category"
                    value={brief.product.category}
                    onChange={setProduct("category")}
                    error={errors["category"]}
                  />
                  <CharCount value={brief.product.category} max={120} />
                </div>
                <div className="space-y-1">
                  <TextField
                    label="Price"
                    id="price"
                    value={brief.product.price}
                    onChange={setProduct("price")}
                    error={errors["price"]}
                  />
                  <CharCount value={brief.product.price} max={60} />
                </div>
              </div>
              <div className="space-y-1">
                <TextAreaField
                  label="Main benefits"
                  id="benefits"
                  required
                  rows={3}
                  value={brief.product.benefits}
                  onChange={setProduct("benefits")}
                  error={errors["benefits"]}
                />
                <CharCount value={brief.product.benefits} max={2000} />
              </div>
              <div className="space-y-1">
                <TextAreaField
                  label="Key features"
                  id="features"
                  rows={3}
                  value={brief.product.features}
                  onChange={setProduct("features")}
                  error={errors["features"]}
                />
                <CharCount value={brief.product.features} max={2000} />
              </div>
              <div className="space-y-1">
                <TextField
                  label="Main selling point"
                  id="selling-point"
                  value={brief.product.sellingPoint}
                  onChange={setProduct("sellingPoint")}
                  error={errors["sellingPoint"]}
                  placeholder="Organic chamomile & tart cherry blend with zero melatonin grogginess"
                />
                <CharCount value={brief.product.sellingPoint} max={500} />
              </div>
              <div className="space-y-1">
                <TextField
                  label="Who is it for?"
                  id="target-audience"
                  required
                  value={brief.product.targetAudience}
                  onChange={setProduct("targetAudience")}
                  error={errors["targetAudience"]}
                />
                <CharCount value={brief.product.targetAudience} max={1000} />
              </div>
              <div className="space-y-2">
                <span className="text-sm font-medium">Product images (optional)</span>
                {user?.id && <ImageUploader userId={user.id} value={images} onChange={setImages} />}
              </div>
            </>
          )}

          {step === 1 && (
            <>
              <div className="space-y-2">
                <span className="text-sm font-medium">Campaign objective *</span>
                <OptionGrid
                  options={OBJECTIVES}
                  value={brief.objective.primary}
                  onChange={(value) =>
                    setBrief((prev) => ({
                      ...prev,
                      objective: { ...prev.objective, primary: value },
                    }))
                  }
                />
                {errors["objective"] && (
                  <p role="alert" className="text-xs font-medium text-destructive">
                    {errors["objective"]}
                  </p>
                )}
              </div>
              <div className="space-y-1">
                <TextAreaField
                  label="Anything else about the goal?"
                  id="objective-custom"
                  rows={3}
                  value={brief.objective.custom}
                  onChange={(value) =>
                    setBrief((prev) => ({
                      ...prev,
                      objective: { ...prev.objective, custom: value },
                    }))
                  }
                  error={errors["objectiveCustom"]}
                />
                <CharCount value={brief.objective.custom} max={500} />
              </div>
            </>
          )}

          {step === 2 && (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1">
                  <TextField
                    label="Age range"
                    id="age"
                    value={brief.audience.ageRange}
                    onChange={setAudience("ageRange")}
                    error={errors["ageRange"]}
                    placeholder="25-45"
                  />
                  <CharCount value={brief.audience.ageRange} max={60} />
                </div>
                <div className="space-y-1">
                  <TextField
                    label="Location"
                    id="location"
                    value={brief.audience.location}
                    onChange={setAudience("location")}
                    error={errors["location"]}
                  />
                  <CharCount value={brief.audience.location} max={160} />
                </div>
              </div>
              <div className="space-y-1">
                <TextAreaField
                  label="Interests"
                  id="interests"
                  rows={3}
                  value={brief.audience.interests}
                  onChange={setAudience("interests")}
                  error={errors["interests"]}
                />
                <CharCount value={brief.audience.interests} max={1000} />
              </div>
              <div className="space-y-1">
                <TextAreaField
                  label="Pain points"
                  id="pain"
                  rows={3}
                  value={brief.audience.painPoints}
                  onChange={setAudience("painPoints")}
                  error={errors["painPoints"]}
                />
                <CharCount value={brief.audience.painPoints} max={1000} />
              </div>
              <div className="space-y-1">
                <TextAreaField
                  label="Desired outcome"
                  id="outcome"
                  rows={3}
                  value={brief.audience.desiredOutcome}
                  onChange={setAudience("desiredOutcome")}
                  error={errors["desiredOutcome"]}
                />
                <CharCount value={brief.audience.desiredOutcome} max={1000} />
              </div>
            </>
          )}

          {step === 3 && (
            <>
              <div className="space-y-2">
                <span className="text-sm font-medium">Visual and copy style *</span>
                <OptionGrid
                  options={STYLES}
                  value={brief.style.preset}
                  onChange={(value) =>
                    setBrief((prev) => ({ ...prev, style: { ...prev.style, preset: value } }))
                  }
                  columns={4}
                />
                {errors["style"] && (
                  <p role="alert" className="text-xs font-medium text-destructive">
                    {errors["style"]}
                  </p>
                )}
              </div>
              <div className="space-y-2">
                <span className="text-sm font-medium">Brand tone</span>
                <OptionGrid
                  options={BRAND_TONES}
                  value={brief.product.brandTone}
                  onChange={setProduct("brandTone")}
                  columns={4}
                />
                {errors["brandTone"] && (
                  <p role="alert" className="text-xs font-medium text-destructive">
                    {errors["brandTone"]}
                  </p>
                )}
              </div>
              <div className="space-y-1">
                <TextField
                  label="Preferred call to action"
                  id="cta"
                  value={brief.product.cta}
                  onChange={setProduct("cta")}
                  error={errors["cta"]}
                  placeholder="Shop now"
                />
                <CharCount value={brief.product.cta} max={120} />
              </div>
              <div className="space-y-1">
                <TextAreaField
                  label="Style notes"
                  id="style-custom"
                  rows={3}
                  value={brief.style.custom}
                  onChange={(value) =>
                    setBrief((prev) => ({ ...prev, style: { ...prev.style, custom: value } }))
                  }
                  error={errors["styleCustom"]}
                />
                <CharCount value={brief.style.custom} max={500} />
              </div>
            </>
          )}

          {step === 4 && (
            <>
              <div className="space-y-1">
                <TextField
                  label="Campaign name"
                  id="campaign-name"
                  value={brief.name}
                  onChange={(value) => setBrief((prev) => ({ ...prev, name: value }))}
                  error={errors["campaignName"]}
                  placeholder={brief.product.name}
                  hint="Leave blank to use the product name."
                />
                <CharCount value={brief.name} max={160} />
              </div>
              <dl className="grid gap-3 text-sm sm:grid-cols-2">
                <Summary label="Product" value={brief.product.name} />
                <Summary label="Brand" value={brief.product.brandName || "—"} />
                <Summary label="Objective" value={brief.objective.primary} />
                <Summary label="Style" value={brief.style.preset} />
                <Summary label="Brand tone" value={brief.product.brandTone || "—"} />
                <Summary label="Audience" value={brief.product.targetAudience} />
                <Summary label="Images" value={`${images.length} uploaded`} />
              </dl>
              {reviewIssues.length > 0 && (
                <div
                  role="alert"
                  className="space-y-3 rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-sm"
                >
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="mt-0.5 size-4 shrink-0 text-destructive" />
                    <div className="space-y-1">
                      <p className="font-semibold text-foreground">
                        Some details are missing ({reviewIssues.length}{" "}
                        {reviewIssues.length === 1 ? "field" : "fields"})
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Fix these fields before saving or generating your campaign.
                      </p>
                    </div>
                  </div>
                  <ul className="space-y-2">
                    {reviewIssues.map((issue) => (
                      <li
                        key={issue.path}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-destructive/20 bg-background/80 px-3 py-2"
                      >
                        <div className="min-w-0">
                          <p className="font-medium text-foreground">
                            {issue.label}{" "}
                            <span className="text-xs font-normal text-muted-foreground">
                              (Step {issue.stepIndex + 1}: {issue.stepLabel})
                            </span>
                          </p>
                          <p className="text-xs text-destructive">{issue.message}</p>
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => jumpToIssueStep(issue.stepIndex)}
                        >
                          {issue.stepIndex === 4 ? "Focus field" : `Go to ${issue.stepLabel}`}
                        </Button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {providerQuery.isSuccess && !aiConfigured && (
                <div
                  role="status"
                  className="flex items-start gap-3 rounded-xl border border-accent/50 bg-accent/10 p-4 text-sm"
                >
                  <AlertTriangle className="mt-0.5 size-4 shrink-0 text-accent-foreground" />
                  <p className="text-foreground/90">
                    <span className="font-semibold">Live AI is not configured.</span> Generating now
                    will fill the campaign with clearly labelled demo data derived from your brief.
                    Add <code className="font-mono text-xs">LOVABLE_API_KEY</code> or{" "}
                    <code className="font-mono text-xs">GEMINI_API_KEY</code> in Project Settings →
                    Secrets, or check{" "}
                    <Link to="/providers" className="underline">
                      AI providers
                    </Link>
                    .
                  </p>
                </div>
              )}
              {submitError && !busy && !savingDraft && (
                <div
                  role="alert"
                  className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-sm"
                >
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="mt-0.5 size-4 shrink-0 text-destructive" />
                    <div className="space-y-1">
                      <p className="font-semibold text-foreground">Campaign generation failed</p>
                      <p className="text-muted-foreground">{submitError}</p>
                      <p className="text-xs text-muted-foreground">
                        Your brief is still intact and retrying will reuse the same campaign. Check{" "}
                        <Link to="/providers" className="underline">
                          AI providers
                        </Link>{" "}
                        if this continues.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="outline" onClick={handleGenerate}>
                      <RefreshCw className="size-4" /> Try again
                    </Button>
                    {createdId && (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          allowLeaveRef.current = true;
                          void navigate({ to: "/campaigns/$id", params: { id: createdId } });
                        }}
                      >
                        Open saved draft
                      </Button>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {activeTwinNotice && (
          <p className="mt-3 text-xs text-muted-foreground" role="status">
            {activeTwinNotice}
          </p>
        )}

        <div className="mt-6 flex items-center justify-between gap-3">
          <Button
            type="button"
            variant="ghost"
            onClick={() => (step === 0 ? navigate({ to: "/dashboard" }) : setStep((s) => s - 1))}
            disabled={busy || savingDraft}
          >
            <ArrowLeft className="size-4" /> {step === 0 ? "Cancel" : "Back"}
          </Button>

          {step < STEPS.length - 1 ? (
            <Button
              type="button"
              onClick={() => {
                if (validateStep()) setStep((s) => s + 1);
              }}
            >
              Continue <ArrowRight className="size-4" />
            </Button>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={handleSaveDraft}
                disabled={busy || savingDraft}
              >
                {savingDraft ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Save className="size-4" />
                )}
                Save draft for later
              </Button>
              <Button
                type="button"
                size="lg"
                onClick={handleGenerate}
                disabled={busy || savingDraft}
              >
                {busy ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Sparkles className="size-4" />
                )}
                {busy ? "Generating campaign…" : "Generate campaign"}
              </Button>
            </div>
          )}
        </div>
      </div>

      <AlertDialog
        open={navigationBlocker.status === "blocked"}
        onOpenChange={(open) => {
          if (!open && navigationBlocker.status === "blocked") navigationBlocker.reset();
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Leave campaign setup?</AlertDialogTitle>
            <AlertDialogDescription>
              Your brief details have not been saved yet and will be lost if you leave now.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              onClick={() => {
                if (navigationBlocker.status === "blocked") navigationBlocker.reset();
              }}
            >
              Stay & keep editing
            </AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                allowLeaveRef.current = true;
                if (navigationBlocker.status === "blocked") navigationBlocker.proceed();
              }}
            >
              Discard & leave
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AppShell>
  );
}

function CharCount({ value, max }: { value: string; max: number }) {
  const over = value.length > max;
  return (
    <p
      className={cn(
        "text-right text-xs tabular-nums",
        over ? "font-medium text-destructive" : "text-muted-foreground",
      )}
    >
      {value.length} / {max}
    </p>
  );
}

function Summary({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-secondary px-4 py-3">
      <dt className="text-xs uppercase tracking-wide text-muted-foreground">{label}</dt>
      <dd className="mt-1 font-medium">{value || "—"}</dd>
    </div>
  );
}
