import { AppShell } from "@/components/app/AppShell";
import { CampaignNav } from "@/components/campaign/CampaignNav";
import { TextField } from "@/components/campaign/fields";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/hooks/useAuth";
import {
  createAssetSlot,
  deleteAsset,
  generateAssetImage,
  listCampaignAssets,
  registerUploadedAsset,
  setAssetSelected,
  syncPlannedAssets,
} from "@/lib/assets.functions";
import { getProviderStatus } from "@/lib/director.functions";
import { getProfile } from "@/lib/profile.functions";
import { supabase } from "@/integrations/supabase/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  Loader2,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/studio/$id")({
  head: () => ({
    meta: [
      { title: "Creative Studio — SnapBrief" },
      {
        name: "description",
        content:
          "Generate, preview and manage the real campaign images, videos, audio and copy assets.",
      },
      { property: "og:title", content: "SnapBrief Creative Studio" },
      { property: "og:description", content: "Real generated campaign assets, stored privately." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: StudioPage,
});

const CATEGORIES = ["Images", "Videos", "Audio", "Social", "Copy"] as const;
type Category = (typeof CATEGORIES)[number];

/**
 * Client-side mirror of the server upload policy in assets.functions.ts.
 * The server re-validates type and size independently — these checks exist
 * only to fail fast with a clear message.
 */
const UPLOAD_ACCEPTED = ["image/png", "image/jpeg", "image/webp", "video/mp4", "video/webm"];
const UPLOAD_MAX_BYTES = { image: 25 * 1024 * 1024, video: 100 * 1024 * 1024 };

function uploadExtension(mimeType: string | null): string {
  switch (mimeType) {
    case "image/jpeg":
      return "jpg";
    case "image/webp":
      return "webp";
    case "video/mp4":
      return "mp4";
    case "video/webm":
      return "webm";
    default:
      return "png";
  }
}

function StudioPage() {
  const { id } = Route.useParams();
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const fetchAssets = useServerFn(listCampaignAssets);
  const fetchProfile = useServerFn(getProfile);
  const fetchProviders = useServerFn(getProviderStatus);
  const sync = useServerFn(syncPlannedAssets);
  const createSlot = useServerFn(createAssetSlot);
  const generate = useServerFn(generateAssetImage);
  const remove = useServerFn(deleteAsset);
  const select = useServerFn(setAssetSelected);
  const registerUpload = useServerFn(registerUploadedAsset);

  const assetsQuery = useQuery({
    queryKey: ["assets", id],
    queryFn: () => fetchAssets({ data: { campaignId: id } }),
  });
  const profileQuery = useQuery({ queryKey: ["profile"], queryFn: () => fetchProfile({}) });
  const providerQuery = useQuery({ queryKey: ["providers"], queryFn: () => fetchProviders({}) });

  const [category, setCategory] = useState<Category>("Images");
  const [newName, setNewName] = useState("");
  const [newPurpose, setNewPurpose] = useState("hero");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const uploadInputRef = useRef<HTMLInputElement>(null);

  const imageProvider = (providerQuery.data ?? []).find((p) => p.id === "image");
  const imageConfigured = Boolean(imageProvider?.configured);
  // Video and voice have no generation implementation in this build; the
  // placeholders below must say so — and say NOT CONFIGURED when no key
  // exists — instead of implying the capability works.
  const videoProvider = (providerQuery.data ?? []).find((p) => p.id === "veo");
  const voiceProvider = (providerQuery.data ?? []).find((p) => p.id === "elevenlabs");

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ["assets", id] });
    await queryClient.invalidateQueries({ queryKey: ["next-steps", id] });
  };
  const fail = (label: string) => (error: Error) =>
    toast.error(label, { description: error.message });

  /**
   * Uploads a finished image or video through the user's own storage session
   * (RLS-scoped to their folder) and registers it on the campaign. The server
   * re-validates ownership, type and size; errors are always surfaced.
   */
  const handleUploadFile = async (file: File) => {
    if (uploading || !user) return;
    if (!UPLOAD_ACCEPTED.includes(file.type)) {
      toast.error("Unsupported file type", {
        description: `${file.name}: upload a PNG, JPEG or WebP image, or an MP4 or WebM video.`,
      });
      return;
    }
    const maxBytes = file.type.startsWith("image/")
      ? UPLOAD_MAX_BYTES.image
      : UPLOAD_MAX_BYTES.video;
    if (file.size === 0) {
      toast.error("Empty file", { description: `${file.name} has no content to upload.` });
      return;
    }
    if (file.size > maxBytes) {
      toast.error("File too large", {
        description: `${file.name} is larger than the ${Math.round(maxBytes / (1024 * 1024))} MB limit.`,
      });
      return;
    }

    setUploading(true);
    try {
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      const path = `${user.id}/uploads/${crypto.randomUUID()}-${safeName}`;
      const { error: uploadError } = await supabase.storage
        .from("campaign-assets")
        .upload(path, file, { contentType: file.type, upsert: false });
      if (uploadError) {
        toast.error("Could not upload the file", { description: uploadError.message });
        return;
      }
      const registered = await registerUpload({
        data: {
          campaignId: id,
          storagePath: path,
          fileName: file.name,
          mimeType: file.type,
          sizeBytes: file.size,
        },
      });
      await refresh();
      toast.success(registered.kind === "video" ? "Video added" : "Image added", {
        description: "Stored privately in this campaign and labelled as a user upload, not AI-generated.",
      });
    } catch (error) {
      toast.error("Could not add the upload", {
        description: error instanceof Error ? error.message : String(error),
      });
    } finally {
      setUploading(false);
    }
  };

  const syncMutation = useMutation({
    mutationFn: () => sync({ data: { campaignId: id } }),
    onSuccess: async (result) => {
      await refresh();
      toast.success(
        result.created
          ? `${result.created} planned asset(s) added`
          : "Nothing new in the asset plan",
      );
    },
    onError: fail("Could not import the asset plan"),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      createSlot({
        data: {
          campaignId: id,
          name: newName.trim(),
          purpose: newPurpose.trim() || "hero",
          prompt: "",
          aspectRatio: "1:1",
        },
      }),
    onSuccess: async () => {
      setNewName("");
      await refresh();
      toast.success("Image slot created");
    },
    onError: fail("Could not create the slot"),
  });

  const generateMutation = useMutation({
    mutationFn: (vars: { assetId: string; asVariation: boolean }) =>
      generate({
        data: { assetId: vars.assetId, asVariation: vars.asVariation, useProductImages: true },
      }),
    onMutate: (vars) => setBusyId(vars.assetId),
    onSettled: () => setBusyId(null),
    onSuccess: async (result) => {
      await refresh();
      if (result?.notice) {
        toast.success("Image generated", { description: result.notice });
      } else {
        toast.success("Image generated");
      }
    },
    onError: fail("Image generation failed"),
  });

  const deleteMutation = useMutation({
    mutationFn: (assetId: string) => remove({ data: { assetId } }),
    onSuccess: async () => {
      await refresh();
      toast.success("Asset deleted");
    },
    onError: fail("Could not delete"),
  });

  const selectMutation = useMutation({
    mutationFn: (vars: { assetId: string; selected: boolean }) =>
      select({ data: { assetId: vars.assetId, selected: vars.selected } }),
    onSuccess: async () => {
      await refresh();
      toast.success("Campaign selection updated");
    },
    onError: fail("Could not update selection"),
  });

  const assets = assetsQuery.data ?? [];
  const visible = assets.filter((asset) => {
    if (category === "Images") return asset.kind === "image";
    if (category === "Videos") return asset.kind === "video";
    if (category === "Audio") return asset.kind === "audio";
    if (category === "Social") return asset.purpose.toLowerCase().includes("social");
    return false;
  });

  return (
    <AppShell email={user?.email ?? null} name={profileQuery.data?.full_name ?? null} hideCreate>
      <Button asChild variant="ghost" size="sm" className="-ml-2">
        <Link to="/campaigns/$id" params={{ id }}>
          <ArrowLeft className="size-4" /> Campaign workspace
        </Link>
      </Button>
      <CampaignNav id={id} current="studio" />

      <header className="mt-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Creative Studio</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Every asset here is real: AI-generated or uploaded by you, stored in your private
            bucket. Uploads are always labelled as user uploads.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={uploadInputRef}
            type="file"
            accept={UPLOAD_ACCEPTED.join(",")}
            className="sr-only"
            aria-label="Upload a finished image or video"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void handleUploadFile(file);
              event.target.value = "";
            }}
          />
          <Button
            variant="outline"
            onClick={() => uploadInputRef.current?.click()}
            disabled={uploading || !user}
          >
            {uploading ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Upload className="size-4" />
            )}
            {uploading ? "Uploading" : "Upload file"}
          </Button>
          <Button
            variant="outline"
            onClick={() => syncMutation.mutate()}
            disabled={syncMutation.isPending}
          >
            {syncMutation.isPending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Plus className="size-4" />
            )}
            Import planned assets
          </Button>
        </div>
      </header>

      {!imageConfigured && (
        <div className="mt-6 rounded-xl border border-destructive/30 bg-destructive/5 p-4">
          <p className="text-sm font-semibold text-destructive">Image generation: NOT CONFIGURED</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Add LOVABLE_API_KEY, or both CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN, in
            Project Settings → Secrets. SnapBrief will never show a fabricated image.
          </p>
        </div>
      )}

      <Tabs
        value={category}
        onValueChange={(value) => setCategory(value as Category)}
        className="mt-6"
      >
        <TabsList className="flex h-auto w-full flex-wrap justify-start gap-1">
          {CATEGORIES.map((item) => (
            <TabsTrigger key={item} value={item}>
              {item}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {category === "Images" && (
        <div className="card-surface mt-4 flex flex-wrap items-end gap-3 p-4">
          <TextField
            label="New image name"
            id="new-asset-name"
            value={newName}
            onChange={setNewName}
            placeholder="Hero shot"
            className="min-w-56 flex-1"
          />
          <TextField
            label="Purpose"
            id="new-asset-purpose"
            value={newPurpose}
            onChange={setNewPurpose}
            placeholder="hero"
            className="min-w-40"
          />
          <Button
            onClick={() => createMutation.mutate()}
            disabled={createMutation.isPending || newName.trim().length < 2}
          >
            {createMutation.isPending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Plus className="size-4" />
            )}
            Add slot
          </Button>
        </div>
      )}

      {category === "Copy" ||
      ((category === "Videos" || category === "Audio") && visible.length === 0) ? (
        <div className="card-surface mt-4 p-8 text-center">
          <p className="text-sm font-semibold">
            {category === "Copy"
              ? "Campaign copy lives in the workspace"
              : category === "Videos"
                ? videoProvider?.configured
                  ? "Videos: provider key present, generation not wired up"
                  : "AI video generation: NOT CONFIGURED"
                : voiceProvider?.configured
                  ? "Voiceover: provider key present, generation not wired up"
                  : "Voiceover generation: NOT CONFIGURED"}
          </p>
          <p className="mx-auto mt-1 max-w-lg text-sm text-muted-foreground">
            {category === "Copy"
              ? "Strategy, ads, social, email, video script and landing copy are edited and exported in the campaign workspace."
              : category === "Videos"
                ? videoProvider?.configured
                  ? "Your video provider key is present, but AI video generation is not wired up in this build, so no video has been produced — nothing is faked. You can upload your own finished video (MP4 or WebM) with the Upload button; it is labelled as a user upload, never as AI-generated."
                  : `Add ${videoProvider?.requiredSecrets.join(" or ") ?? "LOVABLE_API_KEY"} in Project Settings → Secrets to connect a video provider. Until then no video is produced or faked here. You can upload your own finished video (MP4 or WebM) with the Upload button; it is labelled as a user upload, never as AI-generated.`
                : voiceProvider?.configured
                  ? "Your voiceover key is present, but voiceover generation is not wired up in this build, so no audio has been produced — nothing is faked. Any planned items still appear with their status below."
                  : `Add ${voiceProvider?.requiredSecrets.join(" or ") ?? "ELEVENLABS_API_KEY"} in Project Settings → Secrets to connect a voice provider. Until then nothing is faked here. Any planned items still appear with their status below.`}
          </p>
          {category === "Copy" && (
            <Button asChild className="mt-4" variant="outline">
              <Link to="/campaigns/$id" params={{ id }}>
                Open workspace
              </Link>
            </Button>
          )}
        </div>
      ) : null}

      {assetsQuery.isLoading ? (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Skeleton className="h-64 rounded-2xl" />
          <Skeleton className="h-64 rounded-2xl" />
          <Skeleton className="h-64 rounded-2xl" />
        </div>
      ) : assetsQuery.isError ? (
        <p className="mt-6 text-sm text-destructive">{(assetsQuery.error as Error).message}</p>
      ) : visible.length === 0 ? (
        <p className="mt-6 rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
          No {category.toLowerCase()} assets yet.
        </p>
      ) : (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((asset) => {
            const busy = busyId === asset.id || asset.status === "generating";
            return (
              <article key={asset.id} className="card-surface flex flex-col overflow-hidden">
                <div className="flex aspect-square items-center justify-center bg-secondary">
                  {asset.url && asset.status === "ready" ? (
                    asset.kind === "video" ? (
                      <video
                        src={asset.url}
                        controls
                        preload="metadata"
                        aria-label={asset.name}
                        className="size-full bg-black object-contain"
                      />
                    ) : (
                      <img
                        src={asset.url}
                        alt={asset.name}
                        loading="lazy"
                        className="size-full object-cover"
                      />
                    )
                  ) : busy ? (
                    <Loader2 className="size-6 animate-spin text-muted-foreground" />
                  ) : (
                    <span className="px-4 text-center text-xs text-muted-foreground">
                      {asset.status === "failed"
                        ? (asset.error ?? "Generation failed")
                        : "Not generated yet"}
                    </span>
                  )}
                </div>
                <div className="flex flex-1 flex-col gap-2 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="text-sm font-semibold">{asset.name}</h2>
                    <Badge variant="outline" className="shrink-0 capitalize">
                      {asset.status}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {asset.purpose} · v{asset.version}
                    {asset.aspect_ratio ? ` · ${asset.aspect_ratio}` : ""}
                    {asset.model ? ` · ${asset.model}` : ""}
                  </p>
                  {asset.provider === "user-upload" && (
                    <Badge
                      variant="outline"
                      className="w-fit border-border bg-secondary text-muted-foreground"
                    >
                      <Upload className="size-3" /> User upload — not AI generated
                    </Badge>
                  )}
                  {asset.is_selected && (
                    <Badge
                      variant="outline"
                      className="w-fit border-success/40 bg-success/10 text-success"
                    >
                      <CheckCircle2 className="size-3" /> In campaign
                    </Badge>
                  )}
                  <div className="mt-auto flex flex-wrap gap-2 pt-2">
                    {/* AI generation never overwrites a user's own upload. */}
                    {asset.kind === "image" && asset.provider !== "user-upload" && (
                      <>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={!imageConfigured || busy}
                          onClick={() =>
                            generateMutation.mutate({ assetId: asset.id, asVariation: false })
                          }
                        >
                          {busy ? (
                            <Loader2 className="size-4 animate-spin" />
                          ) : asset.status === "ready" ? (
                            <RefreshCw className="size-4" />
                          ) : (
                            <Sparkles className="size-4" />
                          )}
                          {asset.status === "ready" ? "Regenerate" : "Generate"}
                        </Button>
                        {asset.status === "ready" && (
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={!imageConfigured || busy}
                            onClick={() =>
                              generateMutation.mutate({ assetId: asset.id, asVariation: true })
                            }
                          >
                            Variation
                          </Button>
                        )}
                      </>
                    )}
                    {asset.url && asset.status === "ready" && (
                      <Button asChild size="sm" variant="ghost">
                        <a
                          href={asset.url}
                          download={`${asset.name}.${uploadExtension(asset.mime_type)}`}
                          target="_blank"
                          rel="noreferrer"
                        >
                          <Download className="size-4" /> Download
                        </a>
                      </Button>
                    )}
                    {asset.status === "ready" && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          selectMutation.mutate({ assetId: asset.id, selected: !asset.is_selected })
                        }
                        disabled={selectMutation.isPending}
                      >
                        {asset.is_selected ? "Remove from campaign" : "Use in campaign"}
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-destructive"
                      onClick={() => deleteMutation.mutate(asset.id)}
                      disabled={deleteMutation.isPending}
                      aria-label={`Delete ${asset.name}`}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </AppShell>
  );
}
