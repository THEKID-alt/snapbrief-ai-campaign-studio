import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { SECTION_LABELS, type SectionType } from "@/lib/campaign-schema";
import {
  improveSectionFn,
  listSectionVersions,
  restoreSectionVersion,
} from "@/lib/sections.functions";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { History, Loader2, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

/** "Make it better" plus real, restorable version history for one section. */
export function SectionImprove({
  campaignId,
  section,
  isDirty,
  onApplied,
  aiConfigured = true,
  externalBusy = false,
  onBusyChange,
}: {
  campaignId: string;
  section: SectionType;
  isDirty: boolean;
  onApplied: () => void;
  aiConfigured?: boolean;
  externalBusy?: boolean;
  onBusyChange?: (busy: boolean) => void;
}) {
  const client = useQueryClient();
  const improve = useServerFn(improveSectionFn);
  const restore = useServerFn(restoreSectionVersion);
  const list = useServerFn(listSectionVersions);
  const [instruction, setInstruction] = useState("");
  const [showHistory, setShowHistory] = useState(false);

  useEffect(() => {
    setInstruction("");
  }, [section]);

  const versions = useQuery({
    queryKey: ["section-versions", campaignId, section],
    queryFn: () => list({ data: { campaignId, sectionType: section } }),
    enabled: showHistory,
  });
  const refresh = async () => {
    onApplied();
    await Promise.all([
      client.invalidateQueries({ queryKey: ["campaign", campaignId] }),
      client.invalidateQueries({ queryKey: ["campaigns"] }),
      client.invalidateQueries({ queryKey: ["section-versions", campaignId, section] }),
    ]);
  };
  const confirmDiscard = () =>
    !isDirty || window.confirm("This replaces the section and discards unsaved edits. Continue?");
  const improveMutation = useMutation({
    mutationFn: () =>
      improve({
        data: {
          campaignId,
          sectionType: section,
          ...(instruction.trim() ? { instruction: instruction.trim() } : {}),
        },
      }),
    onSuccess: async () => {
      setInstruction("");
      await refresh();
      toast.success(`${SECTION_LABELS[section]} improved — previous version saved to history`);
    },
    onError: (error: Error) =>
      toast.error("Could not improve section", { description: error.message }),
  });
  const restoreMutation = useMutation({
    mutationFn: (versionId: string) => restore({ data: { campaignId, versionId } }),
    onSuccess: async () => {
      await refresh();
      toast.success("Version restored");
    },
    onError: (error: Error) =>
      toast.error("Could not restore version", { description: error.message }),
  });
  const busy = improveMutation.isPending || restoreMutation.isPending;
  useEffect(() => {
    onBusyChange?.(busy);
    return () => onBusyChange?.(false);
  }, [busy, onBusyChange]);

  return (
    <div className="mt-4 rounded-xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor={`improve-${section}`} className="text-sm font-medium">
          Make it better
        </label>
        {!aiConfigured && (
          <Badge
            variant="outline"
            className="border-destructive/30 bg-destructive/5 text-destructive"
          >
            NOT CONFIGURED
          </Badge>
        )}
      </div>
      {!aiConfigured && (
        <p className="mt-1 text-xs text-muted-foreground">
          Add an AI provider key in Project Settings → Secrets (see{" "}
          <Link to="/providers" className="underline">
            AI providers
          </Link>
          ) to run AI improvements.
        </p>
      )}
      <Textarea
        id={`improve-${section}`}
        className="mt-2"
        maxLength={1000}
        rows={2}
        value={instruction}
        onChange={(e) => setInstruction(e.target.value)}
        disabled={!aiConfigured || busy}
        placeholder="Optional: e.g. punchier, more specific benefits, shorter"
      />
      <div className="mt-3 flex flex-wrap gap-2">
        <Button
          size="sm"
          disabled={!aiConfigured || busy || externalBusy}
          onClick={() => confirmDiscard() && improveMutation.mutate()}
        >
          {improveMutation.isPending ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Sparkles className="size-4" />
          )}{" "}
          Improve section
        </Button>
        <Button
          size="sm"
          variant="outline"
          aria-expanded={showHistory}
          onClick={() => setShowHistory((v) => !v)}
        >
          <History className="size-4" /> {showHistory ? "Hide history" : "Version history"}
        </Button>
      </div>
      {showHistory && (
        <div className="mt-4 space-y-2">
          {versions.isPending ? (
            <p className="text-sm text-muted-foreground">Loading versions…</p>
          ) : versions.isError ? (
            <div role="alert" className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <p className="text-destructive">{versions.error.message}</p>
              <Button size="sm" variant="outline" onClick={() => versions.refetch()}>
                Try again
              </Button>
            </div>
          ) : versions.data.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No earlier versions yet. Improving or restoring saves one.
            </p>
          ) : (
            versions.data.map((v) => (
              <div
                key={v.id}
                className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2 text-sm"
              >
                <div>
                  <p className="font-medium">
                    {new Date(v.created_at).toLocaleString()} · {v.source}
                  </p>
                  {v.note && <p className="text-muted-foreground">{v.note}</p>}
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy || externalBusy}
                  onClick={() => confirmDiscard() && restoreMutation.mutate(v.id)}
                >
                  Restore
                </Button>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
