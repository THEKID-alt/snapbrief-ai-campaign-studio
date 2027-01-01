import { AppShell } from "@/components/app/AppShell";
import { Button } from "@/components/ui/button";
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
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/hooks/useAuth";
import {
  deleteCampaignMemory,
  listCampaignMemories,
  saveCampaignMemory,
  setCampaignMemoryStatus,
} from "@/lib/memory/memory.functions";
import type { CampaignMemory } from "@/lib/memory/memory-schema";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Archive, ArchiveRestore, Pencil, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/memory")({
  head: () => ({
    meta: [
      { title: "Campaign Memory — SnapBrief" },
      {
        name: "description",
        content:
          "Manage the brand notes SnapBrief uses as user preferences in campaign generation.",
      },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: MemoryPage,
});

function MemoryPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const fetchMemories = useServerFn(listCampaignMemories);
  const saveMemory = useServerFn(saveCampaignMemory);
  const setStatus = useServerFn(setCampaignMemoryStatus);
  const removeMemory = useServerFn(deleteCampaignMemory);

  const listQuery = useQuery({
    queryKey: ["campaign-memories"],
    queryFn: () => fetchMemories({}),
  });

  const [brandName, setBrandName] = useState("");
  const [content, setContent] = useState("");
  const [editing, setEditing] = useState<CampaignMemory | null>(null);
  const [deleting, setDeleting] = useState<CampaignMemory | null>(null);
  const [busy, setBusy] = useState(false);

  const memories = listQuery.data ?? [];
  const activeCount = memories.filter((memory) => memory.status === "active").length;

  const startEdit = (memory: CampaignMemory) => {
    setEditing(memory);
    setBrandName(memory.brand_name);
    setContent(memory.content);
  };

  const cancelEdit = () => {
    setEditing(null);
    setBrandName("");
    setContent("");
  };

  const submit = async () => {
    if (!brandName.trim() || !content.trim()) {
      toast.error("Brand and note are required");
      return;
    }
    setBusy(true);
    try {
      await saveMemory({
        data: {
          id: editing?.id,
          brand_name: brandName.trim(),
          content: content.trim(),
          status: editing?.status ?? "active",
        },
      });
      await queryClient.invalidateQueries({ queryKey: ["campaign-memories"] });
      toast.success(editing ? "Memory updated" : "Memory saved");
      cancelEdit();
    } catch (error) {
      toast.error("Could not save memory", {
        description: error instanceof Error ? error.message : "Please try again.",
      });
    } finally {
      setBusy(false);
    }
  };

  const changeStatus = async (memory: CampaignMemory, status: "active" | "archived") => {
    setBusy(true);
    try {
      await setStatus({ data: { id: memory.id, status } });
      await queryClient.invalidateQueries({ queryKey: ["campaign-memories"] });
      toast.success(status === "archived" ? "Memory archived" : "Memory restored");
    } catch (error) {
      toast.error("Could not update memory", {
        description: error instanceof Error ? error.message : "Please try again.",
      });
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!deleting) return;
    setBusy(true);
    try {
      await removeMemory({ data: { id: deleting.id } });
      await queryClient.invalidateQueries({ queryKey: ["campaign-memories"] });
      toast.success("Memory deleted");
      setDeleting(null);
    } catch (error) {
      toast.error("Could not delete memory", {
        description: error instanceof Error ? error.message : "Please try again.",
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppShell email={user?.email ?? null} name={null}>
      <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight">Campaign Memory</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Brand notes you save here are used as user preferences in matching campaigns.
            </p>
          </div>
          <span className="rounded-full border px-3 py-1 text-xs font-semibold text-muted-foreground">
            {activeCount} active
          </span>
        </div>

        <div className="card-surface mt-6 space-y-4 p-6">
          <h2 className="text-sm font-semibold">{editing ? "Edit memory" : "Add memory"}</h2>
          <div className="space-y-2">
            <label htmlFor="memory-brand" className="text-sm font-medium">
              Brand name
            </label>
            <Input
              id="memory-brand"
              value={brandName}
              onChange={(event) => setBrandName(event.target.value)}
              placeholder="Aurora Botanicals"
              maxLength={120}
              required
            />
          </div>
          <div className="space-y-2">
            <label htmlFor="memory-content" className="text-sm font-medium">
              Note
            </label>
            <Textarea
              id="memory-content"
              value={content}
              onChange={(event) => setContent(event.target.value)}
              placeholder="A note about this brand that should guide future campaigns."
              rows={4}
              maxLength={500}
              required
            />
            <p className="text-xs text-muted-foreground">
              {content.length}/500 characters. This note will only be used for this brand.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={submit} disabled={busy}>
              {editing ? "Save changes" : "Save memory"}
            </Button>
            {editing && (
              <Button type="button" variant="ghost" onClick={cancelEdit} disabled={busy}>
                Cancel
              </Button>
            )}
          </div>
        </div>

        {listQuery.isLoading && (
          <div className="mt-6 space-y-3">
            <div className="h-24 animate-pulse rounded-xl border bg-muted/40" />
            <div className="h-24 animate-pulse rounded-xl border bg-muted/40" />
          </div>
        )}

        {listQuery.isError && (
          <div
            role="alert"
            className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-sm"
          >
            <p className="text-foreground/90">
              Campaign memories could not be loaded. The table may not exist yet, or the request
              failed.
            </p>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void listQuery.refetch()}
            >
              Retry
            </Button>
          </div>
        )}

        {!listQuery.isLoading && !listQuery.isError && memories.length === 0 && (
          <div className="mt-6 rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
            No campaign memories yet. Add a brand note above.
          </div>
        )}

        {!listQuery.isLoading && !listQuery.isError && memories.length > 0 && (
          <ul className="mt-6 space-y-3">
            {memories.map((memory) => (
              <li
                key={memory.id}
                className="card-surface flex flex-wrap items-start justify-between gap-3 p-4"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold">{memory.brand_name}</p>
                    <span
                      className={
                        memory.status === "active"
                          ? "rounded-full bg-success/10 px-2 py-0.5 text-xs font-semibold text-success"
                          : "rounded-full bg-muted px-2 py-0.5 text-xs font-semibold text-muted-foreground"
                      }
                    >
                      {memory.status}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">{memory.content}</p>
                </div>
                <div className="flex flex-wrap gap-1">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    aria-label={`Edit ${memory.brand_name} memory`}
                    onClick={() => startEdit(memory)}
                  >
                    <Pencil className="size-4" />
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    aria-label={
                      memory.status === "active"
                        ? `Archive ${memory.brand_name} memory`
                        : `Restore ${memory.brand_name} memory`
                    }
                    disabled={busy}
                    onClick={() =>
                      void changeStatus(memory, memory.status === "active" ? "archived" : "active")
                    }
                  >
                    {memory.status === "active" ? (
                      <Archive className="size-4" />
                    ) : (
                      <ArchiveRestore className="size-4" />
                    )}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    aria-label={`Delete ${memory.brand_name} memory`}
                    onClick={() => setDeleting(memory)}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <AlertDialog open={deleting !== null} onOpenChange={(open) => !open && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this memory?</AlertDialogTitle>
            <AlertDialogDescription>
              This removes the note for {deleting?.brand_name ?? "this brand"}. It cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
            <AlertDialogAction disabled={busy} onClick={() => void remove()}>
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AppShell>
  );
}
