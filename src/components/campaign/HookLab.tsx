import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { copyToClipboard } from "@/lib/export";
import { applyHook, getLabState, runHookLab } from "@/lib/lab.functions";
import { deleteSavedHook, getPlatformState, saveHook } from "@/lib/platform.functions";
import type { Variation } from "@/lib/production-schema";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { BookmarkPlus, Copy, Loader2, Sparkles, Trash2, Zap } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

const CHANNELS = [
  "short-form video",
  "instagram",
  "tiktok",
  "facebook",
  "linkedin",
  "email",
] as const;

/** Hook Lab: generate, save, and apply hooks to a variation or the production plan. */
export function HookLab({
  campaignId,
  variations,
  selectedVariationId,
  hasPlan,
  textConfigured,
}: {
  campaignId: string;
  variations: Variation[];
  selectedVariationId: string | null;
  hasPlan: boolean;
  textConfigured: boolean;
}) {
  const queryClient = useQueryClient();
  const fetchLab = useServerFn(getLabState);
  const fetchPlatform = useServerFn(getPlatformState);
  const run = useServerFn(runHookLab);
  const save = useServerFn(saveHook);
  const remove = useServerFn(deleteSavedHook);
  const apply = useServerFn(applyHook);

  const labQuery = useQuery({
    queryKey: ["lab", campaignId],
    queryFn: () => fetchLab({ data: { id: campaignId } }),
  });
  const platformQuery = useQuery({
    queryKey: ["platform-state", campaignId],
    queryFn: () => fetchPlatform({ data: { id: campaignId } }),
  });

  const [channel, setChannel] = useState<string>("short-form video");
  const [count, setCount] = useState(6);

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: ["lab", campaignId] });
    await queryClient.invalidateQueries({ queryKey: ["platform-state", campaignId] });
  };

  const runMutation = useMutation({
    mutationFn: () => run({ data: { id: campaignId, channel, count } }),
    onSuccess: async () => {
      await invalidate();
      toast.success("Hooks generated");
    },
    onError: (error: Error) =>
      toast.error("Could not generate hooks", { description: error.message }),
  });

  const saveMutation = useMutation({
    mutationFn: (args: { hook: string; why: string; style: string }) =>
      save({
        data: {
          id: campaignId,
          hook: args.hook,
          why: args.why,
          style: args.style,
          channel: labQuery.data?.hooks?.channel ?? channel,
        },
      }),
    onSuccess: async () => {
      await invalidate();
      toast.success("Hook saved");
    },
    onError: (error: Error) =>
      toast.error("Could not save the hook", { description: error.message }),
  });

  const deleteMutation = useMutation({
    mutationFn: (hookId: string) => remove({ data: { id: campaignId, hookId } }),
    onSuccess: async () => {
      await invalidate();
      toast.success("Hook removed");
    },
    onError: (error: Error) => toast.error("Could not remove", { description: error.message }),
  });

  const applyMutation = useMutation({
    mutationFn: (args: { hook: string; target: "variation" | "plan" }) =>
      apply({
        data: {
          id: campaignId,
          hook: args.hook,
          target: args.target,
          ...(args.target === "variation" && selectedVariationId
            ? { variationId: selectedVariationId }
            : {}),
        },
      }),
    onSuccess: async (_data, args) => {
      await invalidate();
      toast.success(
        args.target === "plan"
          ? "Hook applied to the production plan"
          : "Hook applied to the selected variation",
      );
    },
    onError: (error: Error) =>
      toast.error("Could not apply the hook", { description: error.message }),
  });

  const hooks = labQuery.data?.hooks?.items ?? [];
  const saved = platformQuery.data?.savedHooks ?? [];
  const selected = variations.find((v) => v.id === selectedVariationId) ?? null;

  const applyButtons = (hook: string) => (
    <>
      <Button
        size="sm"
        variant="outline"
        disabled={!selected || applyMutation.isPending}
        onClick={() => applyMutation.mutate({ hook, target: "variation" })}
      >
        <Zap className="size-4" /> Apply to{" "}
        {selected ? selected.label || "selected variation" : "variation"}
      </Button>
      <Button
        size="sm"
        variant="outline"
        disabled={!hasPlan || applyMutation.isPending}
        onClick={() => applyMutation.mutate({ hook, target: "plan" })}
      >
        <Zap className="size-4" /> Apply to plan
      </Button>
    </>
  );

  return (
    <section className="card-surface p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Hook Lab</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Generate opening lines for a specific channel, save the ones you like, and push them
            into a variation or your production plan.
          </p>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-end gap-3">
        <div className="space-y-2">
          <p className="text-sm font-medium">Channel</p>
          <div className="flex flex-wrap gap-2">
            {CHANNELS.map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={channel === value}
                onClick={() => setChannel(value)}
                className={
                  channel === value
                    ? "rounded-lg border border-primary bg-secondary px-3 py-1.5 text-sm font-medium text-secondary-foreground"
                    : "rounded-lg border border-border px-3 py-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
                }
              >
                {value}
              </button>
            ))}
          </div>
        </div>
        <div className="w-28 space-y-2">
          <label htmlFor="hook-count" className="text-sm font-medium">
            How many
          </label>
          <Input
            id="hook-count"
            type="number"
            min={3}
            max={10}
            value={count}
            onChange={(event) =>
              setCount(Math.min(10, Math.max(3, Number(event.target.value) || 6)))
            }
          />
        </div>
        <Button
          onClick={() => runMutation.mutate()}
          disabled={!textConfigured || runMutation.isPending}
        >
          {runMutation.isPending ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Sparkles className="size-4" />
          )}
          Generate hooks
        </Button>
      </div>

      {!textConfigured && (
        <p className="mt-3 text-xs font-medium text-destructive">
          NOT CONFIGURED — hook generation needs the AI text provider.
        </p>
      )}

      {hooks.length > 0 && (
        <div className="mt-5 space-y-3">
          <h3 className="text-sm font-semibold">
            Latest hooks {labQuery.data?.hooks?.channel ? `· ${labQuery.data.hooks.channel}` : ""}
          </h3>
          {hooks.map((item) => (
            <div key={item.id} className="rounded-xl border border-border p-4">
              <p className="text-sm font-medium">{item.hook}</p>
              {item.why && <p className="mt-1 text-sm text-muted-foreground">{item.why}</p>}
              {item.style && (
                <Badge variant="outline" className="mt-2">
                  {item.style}
                </Badge>
              )}
              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={async () => {
                    const ok = await copyToClipboard(item.hook);
                    if (ok) toast.success("Hook copied");
                    else toast.error("Copy failed — your browser blocked clipboard access");
                  }}
                >
                  <Copy className="size-4" /> Copy
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={saveMutation.isPending}
                  onClick={() =>
                    saveMutation.mutate({ hook: item.hook, why: item.why, style: item.style })
                  }
                >
                  <BookmarkPlus className="size-4" /> Save
                </Button>
                {applyButtons(item.hook)}
              </div>
            </div>
          ))}
        </div>
      )}

      {saved.length > 0 && (
        <div className="mt-6">
          <h3 className="text-sm font-semibold">Saved hooks</h3>
          <div className="mt-3 space-y-3">
            {saved.map((item) => (
              <div key={item.id} className="rounded-xl border border-border p-4">
                <p className="text-sm font-medium">{item.hook}</p>
                {item.channel && (
                  <Badge variant="secondary" className="mt-2">
                    {item.channel}
                  </Badge>
                )}
                <div className="mt-3 flex flex-wrap gap-2">
                  {applyButtons(item.hook)}
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={deleteMutation.isPending}
                    onClick={() => deleteMutation.mutate(item.id)}
                  >
                    <Trash2 className="size-4" /> Remove
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
