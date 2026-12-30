import { AppShell } from "@/components/app/AppShell";
import { ListEditor } from "@/components/campaign/ListEditor";
import { TextAreaField, TextField } from "@/components/campaign/fields";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/hooks/useAuth";
import { brandKitSchema, type BrandKit } from "@/lib/intelligence-schema";
import { getBrandKit, getProfile, saveBrandKit } from "@/lib/profile.functions";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, Palette, RotateCcw, Save } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/brand-kit")({
  head: () => ({
    meta: [
      { title: "Brand Kit — SnapBrief" },
      {
        name: "description",
        content:
          "Store your brand colours, typography, tone, audience and language rules so every SnapBrief campaign stays on-brand.",
      },
      { property: "og:title", content: "SnapBrief Brand Kit" },
      { property: "og:description", content: "Persistent brand truth reused by every campaign." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: BrandKitPage,
});

function BrandKitPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const fetchKit = useServerFn(getBrandKit);
  const fetchProfile = useServerFn(getProfile);
  const save = useServerFn(saveBrandKit);

  const kitQuery = useQuery({ queryKey: ["brand-kit"], queryFn: () => fetchKit({}) });
  const profileQuery = useQuery({ queryKey: ["profile"], queryFn: () => fetchProfile({}) });

  const initial = useMemo<BrandKit>(
    () => brandKitSchema.parse(kitQuery.data ?? {}),
    [kitQuery.data],
  );
  const [form, setForm] = useState<BrandKit>(initial);
  useEffect(() => setForm(initial), [initial]);

  const dirty = JSON.stringify(form) !== JSON.stringify(initial);
  const set = <K extends keyof BrandKit>(key: K, value: BrandKit[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const mutation = useMutation({
    mutationFn: () => save({ data: { brandKit: form } }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["brand-kit"] });
      toast.success("Brand Kit saved");
    },
    onError: (error: Error) =>
      toast.error("Could not save the Brand Kit", { description: error.message }),
  });

  return (
    <AppShell email={user?.email ?? null} name={profileQuery.data?.full_name ?? null} hideCreate>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-3xl font-semibold tracking-tight">
            <Palette className="size-6 text-primary" /> Brand Kit
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            This is your persistent brand truth. SnapBrief automatically injects it into every new
            campaign brief, every piece of copy and every image prompt — so you never have to repeat
            yourself. Changes apply to future generations, not to already-generated content.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setForm(initial)} disabled={!dirty}>
            <RotateCcw className="size-4" /> Reset
          </Button>
          <Button onClick={() => mutation.mutate()} disabled={!dirty || mutation.isPending}>
            {mutation.isPending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Save className="size-4" />
            )}
            Save Brand Kit
          </Button>
        </div>
      </header>

      {kitQuery.isLoading ? (
        <div className="mt-8 space-y-4">
          <Skeleton className="h-32 rounded-2xl" />
          <Skeleton className="h-64 rounded-2xl" />
        </div>
      ) : kitQuery.isError ? (
        <div role="alert" className="card-surface mt-8 space-y-4 p-6">
          <p className="text-sm text-destructive">
            {kitQuery.error instanceof Error
              ? kitQuery.error.message
              : "Could not load your Brand Kit."}
          </p>
          <Button
            variant="outline"
            disabled={kitQuery.isFetching}
            onClick={() => kitQuery.refetch()}
          >
            {kitQuery.isFetching ? "Retrying..." : "Try again"}
          </Button>
        </div>
      ) : (
        <>
          <div className="card-surface mt-8 grid gap-5 p-5 md:grid-cols-2">
            <TextField
              label="Brand name"
              id="bk-name"
              value={form.brandName}
              onChange={(value) => set("brandName", value)}
            />
            <TextField
              label="Preferred language"
              id="bk-language"
              value={form.language}
              onChange={(value) => set("language", value)}
              placeholder="English (UK)"
            />
            <TextAreaField
              label="Brand description"
              id="bk-description"
              rows={4}
              value={form.description}
              onChange={(value) => set("description", value)}
              className="md:col-span-2"
            />
            <TextField
              label="Tone of voice"
              id="bk-tone"
              value={form.tone}
              onChange={(value) => set("tone", value)}
              placeholder="Confident, warm, no hype"
            />
            <TextField
              label="Default call to action"
              id="bk-cta"
              value={form.cta}
              onChange={(value) => set("cta", value)}
            />
            <TextAreaField
              label="Core audience"
              id="bk-audience"
              rows={3}
              value={form.audience}
              onChange={(value) => set("audience", value)}
              className="md:col-span-2"
            />
          </div>

          <div className="card-surface mt-6 grid gap-5 p-5 md:grid-cols-2">
            <TextField
              label="Typography"
              id="bk-typography"
              value={form.typography}
              onChange={(value) => set("typography", value)}
              placeholder="Plus Jakarta Sans headings, Inter body"
            />
            <TextField
              label="Logo reference"
              id="bk-logo"
              value={form.logoPath}
              onChange={(value) => set("logoPath", value)}
              hint="Text reference or a link you control. Logo file upload is not implemented yet, so nothing is stored here beyond this note."
            />
            <TextAreaField
              label="Visual style"
              id="bk-visual"
              rows={3}
              value={form.visualStyle}
              onChange={(value) => set("visualStyle", value)}
              className="md:col-span-2"
              hint="Photography, lighting and composition rules used in image prompts."
            />
            <ListEditor
              label="Brand colours"
              id="bk-colors"
              value={form.colors}
              onChange={(next) => set("colors", next.slice(0, 8))}
              hint="One per line, e.g. #101828 or 'warm amber'. Max 8."
            />
            <div className="flex flex-wrap items-start gap-2 pt-2 md:pt-8">
              {form.colors.length === 0 ? (
                <p className="text-xs text-muted-foreground">No colours yet.</p>
              ) : (
                form.colors.map((color) => (
                  <span
                    key={color}
                    className="flex max-w-full items-center gap-2 break-all rounded-full border border-border px-3 py-1 text-xs"
                  >
                    <span
                      aria-hidden
                      className="size-3 rounded-full border border-border"
                      style={{
                        background: /^#|^rgb|^oklch/i.test(color.trim()) ? color : "transparent",
                      }}
                    />
                    {color}
                  </span>
                ))
              )}
            </div>
            <ListEditor
              label="Words to use"
              id="bk-words-use"
              value={form.wordsToUse}
              onChange={(next) => set("wordsToUse", next.slice(0, 30))}
            />
            <ListEditor
              label="Words to avoid"
              id="bk-words-avoid"
              value={form.wordsToAvoid}
              onChange={(next) => set("wordsToAvoid", next.slice(0, 30))}
            />
          </div>

          {dirty && (
            <p className="mt-4 text-xs font-medium text-accent-foreground">Unsaved changes</p>
          )}
        </>
      )}
    </AppShell>
  );
}
