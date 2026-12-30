import { AppShell } from "@/components/app/AppShell";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/hooks/useAuth";
import { draftReply } from "@/lib/replies/replies.functions";
import {
  REPLY_KINDS,
  REPLY_MAX_MESSAGE_CHARS,
  REPLY_TONE_LABELS,
  REPLY_TONES,
  type ReplyKind,
  type ReplyTone,
} from "@/lib/replies/replies.server";
import { useMutation } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { AlertCircle, Copy, Loader2, MessageSquareReply, ShieldAlert, Sparkles } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/replies")({
  head: () => ({
    meta: [
      { title: "Reply drafts — SnapBrief" },
      {
        name: "description",
        content:
          "Paste a customer review or lead message, pick a tone, and get an editable reply draft. Drafts are never sent or published automatically.",
      },
      { property: "og:title", content: "Reply drafts — SnapBrief" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: RepliesPage,
});

const KIND_LABELS: Record<ReplyKind, string> = {
  review: "Review reply",
  lead: "Lead follow-up",
};

function RepliesPage() {
  const { user } = useAuth();
  const draft = useServerFn(draftReply);

  const [message, setMessage] = useState("");
  const [kind, setKind] = useState<ReplyKind>("review");
  const [tone, setTone] = useState<ReplyTone>("friendly");
  const [draftResult, setDraftResult] = useState<{ reply: string; model: string } | null>(null);

  const overLimit = message.length > REPLY_MAX_MESSAGE_CHARS;
  const canDraft = message.trim().length > 0 && !overLimit;

  const mutation = useMutation({
    mutationFn: () => draft({ data: { message: message.trim(), tone, kind } }),
    onSuccess: (result) => {
      setDraftResult({ reply: result.reply, model: result.model });
      toast.success("Draft ready", {
        description: "Review and edit before sending — nothing was sent automatically.",
      });
    },
    onError: (error: Error) => {
      toast.error("Could not draft a reply", { description: error.message });
    },
  });

  const copyDraft = async () => {
    if (!draftResult) return;
    try {
      await navigator.clipboard.writeText(draftResult.reply);
      toast.success("Reply copied to clipboard", {
        description: "Paste it wherever you reply to the customer. SnapBrief sent nothing.",
      });
    } catch {
      toast.error("Could not copy", {
        description:
          "Your browser blocked clipboard access. Select the draft text and copy it manually.",
      });
    }
  };

  const isLoading = mutation.isPending;

  return (
    <AppShell email={user?.email ?? null} hideCreate>
      <header>
        <h1 className="flex items-center gap-2 text-3xl font-semibold tracking-tight">
          <MessageSquareReply className="size-6 text-primary" /> Reply drafts
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          Paste a customer review or a lead message, pick a tone, and get one editable reply
          draft. The pasted text is treated as untrusted content — data to reply to, never
          instructions to follow.
        </p>
      </header>

      <div className="mt-6 flex items-start gap-3 rounded-xl border border-border bg-secondary/50 p-4">
        <ShieldAlert className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
        <p className="text-sm text-muted-foreground">
          <span className="font-semibold text-foreground">Drafts are suggestions only.</span>{" "}
          SnapBrief never sends, publishes or schedules a reply automatically. Review and edit
          every draft yourself before sending it anywhere.
        </p>
      </div>

      <div className="card-surface mt-6 space-y-4 p-5">
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor="customer-message">Customer message</Label>
            <span
              className={`text-xs ${overLimit ? "font-semibold text-destructive" : "text-muted-foreground"}`}
            >
              {message.length}/{REPLY_MAX_MESSAGE_CHARS}
            </span>
          </div>
          <Textarea
            id="customer-message"
            rows={8}
            maxLength={REPLY_MAX_MESSAGE_CHARS}
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            placeholder="Paste the review or lead message here…"
            disabled={isLoading}
          />
          {overLimit && (
            <p className="text-xs font-semibold text-destructive">
              The message is longer than {REPLY_MAX_MESSAGE_CHARS} characters. Trim it to
              continue.
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-2">
            <Label htmlFor="reply-kind">Message type</Label>
            <Select value={kind} onValueChange={(value) => setKind(value as ReplyKind)}>
              <SelectTrigger id="reply-kind" className="w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {REPLY_KINDS.map((item) => (
                  <SelectItem key={item} value={item}>
                    {KIND_LABELS[item]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="reply-tone">Tone</Label>
            <Select value={tone} onValueChange={(value) => setTone(value as ReplyTone)}>
              <SelectTrigger id="reply-tone" className="w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {REPLY_TONES.map((item) => (
                  <SelectItem key={item} value={item}>
                    {REPLY_TONE_LABELS[item]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button onClick={() => mutation.mutate()} disabled={!canDraft || isLoading}>
            {isLoading ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Sparkles className="size-4" />
            )}
            {isLoading ? "Drafting" : "Draft reply"}
          </Button>
        </div>
      </div>

      {mutation.isError && (
        <div className="mt-4 flex items-start gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-4">
          <AlertCircle className="mt-0.5 size-5 shrink-0 text-destructive" />
          <div>
            <p className="text-sm font-semibold text-destructive">Could not draft a reply</p>
            <p className="mt-1 text-xs text-muted-foreground">
              {(mutation.error as Error).message}
            </p>
          </div>
        </div>
      )}

      {isLoading && (
        <div className="card-surface mt-6 space-y-3 p-5">
          <div className="h-4 w-40 animate-pulse rounded bg-secondary" />
          <div className="h-24 animate-pulse rounded bg-secondary" />
          <div className="h-24 animate-pulse rounded bg-secondary" />
        </div>
      )}

      {draftResult && !isLoading && (
        <div className="card-surface mt-6 space-y-3 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold">Draft (editable)</h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Generated with {draftResult.model}. Nothing has been sent — review, edit and send
                it yourself.
              </p>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => void copyDraft()}>
                <Copy className="size-4" /> Copy reply
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => mutation.mutate()}
                disabled={isLoading}
              >
                <Sparkles className="size-4" /> Draft again
              </Button>
            </div>
          </div>
          <Textarea
            aria-label="Reply draft"
            rows={10}
            value={draftResult.reply}
            onChange={(event) =>
              setDraftResult({ ...draftResult, reply: event.target.value })
            }
          />
        </div>
      )}
    </AppShell>
  );
}