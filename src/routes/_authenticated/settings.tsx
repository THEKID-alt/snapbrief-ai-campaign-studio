import { AppShell } from "@/components/app/AppShell";
import { OptionGrid, TextAreaField, TextField } from "@/components/campaign/fields";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/hooks/useAuth";
import { BRAND_TONES } from "@/lib/campaign-schema";
import { getProfile, updateProfile } from "@/lib/profile.functions";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => ({
    meta: [
      { title: "Settings — SnapBrief brand defaults" },
      {
        name: "description",
        content:
          "Set your brand voice, audience and account details so every SnapBrief campaign starts on-brand.",
      },
      { property: "og:title", content: "SnapBrief settings" },
      { property: "og:description", content: "Manage your brand defaults and account." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: SettingsPage,
});

type FormState = {
  full_name: string;
  brand_name: string;
  brand_description: string;
  brand_website: string;
  default_brand_tone: string;
  default_target_audience: string;
};

const emptyForm: FormState = {
  full_name: "",
  brand_name: "",
  brand_description: "",
  brand_website: "",
  default_brand_tone: "",
  default_target_audience: "",
};

function SettingsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const fetchProfile = useServerFn(getProfile);
  const saveProfile = useServerFn(updateProfile);

  const profileQuery = useQuery({ queryKey: ["profile"], queryFn: () => fetchProfile({}) });
  const [form, setForm] = useState<FormState>(emptyForm);

  useEffect(() => {
    const profile = profileQuery.data;
    if (!profile) return;
    setForm({
      full_name: profile.full_name ?? "",
      brand_name: profile.brand_name ?? "",
      brand_description: profile.brand_description ?? "",
      brand_website: profile.brand_website ?? "",
      default_brand_tone: profile.default_brand_tone ?? "",
      default_target_audience: profile.default_target_audience ?? "",
    });
  }, [profileQuery.data]);

  const mutation = useMutation({
    mutationFn: () => saveProfile({ data: form }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["profile"] });
      toast.success("Settings saved");
    },
    onError: (error: Error) => toast.error("Could not save", { description: error.message }),
  });

  const set = (key: keyof FormState) => (value: string) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  return (
    <AppShell email={user?.email ?? null} name={profileQuery.data?.full_name ?? null}>
      <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6">
        <h1 className="text-3xl font-semibold tracking-tight">Settings</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Brand defaults prefill every new campaign brief so you don't retype them.
        </p>

        {profileQuery.isLoading ? (
          <div className="mt-8 space-y-4">
            <Skeleton className="h-24 rounded-2xl" />
            <Skeleton className="h-64 rounded-2xl" />
          </div>
        ) : profileQuery.isError || !profileQuery.data ? (
          <div role="alert" className="card-surface mt-8 space-y-4 p-6">
            <p className="text-sm text-destructive">
              Settings could not load. Your saved details have not been changed.
            </p>
            <Button
              variant="outline"
              disabled={profileQuery.isFetching}
              onClick={() => profileQuery.refetch()}
            >
              {profileQuery.isFetching ? "Retrying..." : "Try again"}
            </Button>
          </div>
        ) : (
          <form
            className="mt-8 space-y-6"
            onSubmit={(event) => {
              event.preventDefault();
              mutation.mutate();
            }}
          >
            <section className="card-surface space-y-4 p-6">
              <h2 className="text-lg font-semibold">Account</h2>
              <TextField
                label="Full name"
                id="full_name"
                value={form.full_name}
                onChange={set("full_name")}
              />
              <div className="rounded-lg bg-secondary px-4 py-3 text-sm">
                <span className="text-muted-foreground">Email</span>
                <p className="break-all font-medium">{user?.email}</p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-lg bg-secondary px-4 py-3 text-sm">
                  <span className="text-muted-foreground">Plan</span>
                  <p className="font-medium capitalize">{profileQuery.data?.plan ?? "free"}</p>
                </div>
                <div className="rounded-lg bg-secondary px-4 py-3 text-sm">
                  <span className="text-muted-foreground">Generations used</span>
                  <p className="font-medium">
                    {profileQuery.data?.ai_credits_used ?? 0} /{" "}
                    {profileQuery.data?.ai_credits_limit ?? 0}
                  </p>
                </div>
              </div>
            </section>

            <section className="card-surface space-y-4 p-6">
              <h2 className="text-lg font-semibold">Brand defaults</h2>
              <TextField
                label="Brand name"
                id="brand_name"
                value={form.brand_name}
                onChange={set("brand_name")}
              />
              <TextField
                label="Website"
                id="brand_website"
                value={form.brand_website}
                onChange={set("brand_website")}
                placeholder="https://"
              />
              <TextAreaField
                label="What your brand does"
                id="brand_description"
                rows={4}
                value={form.brand_description}
                onChange={set("brand_description")}
              />
              <TextAreaField
                label="Default target audience"
                id="default_target_audience"
                rows={3}
                value={form.default_target_audience}
                onChange={set("default_target_audience")}
              />
              <div className="space-y-2">
                <span className="text-sm font-medium">Default brand tone</span>
                <OptionGrid
                  options={BRAND_TONES}
                  value={form.default_brand_tone}
                  onChange={set("default_brand_tone")}
                  columns={4}
                />
              </div>
            </section>

            <div className="flex justify-end">
              <Button type="submit" size="lg" disabled={mutation.isPending}>
                {mutation.isPending && <Loader2 className="size-4 animate-spin" />} Save settings
              </Button>
            </div>
          </form>
        )}
      </div>
    </AppShell>
  );
}
