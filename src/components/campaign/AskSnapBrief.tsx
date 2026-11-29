import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { askSnapBrief, listCampaignMessages } from "@/lib/director.functions";
import { cn } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle, CornerDownLeft, Loader2, MessagesSquare } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

const EXAMPLES = [
  "Make the campaign more luxurious",
  "Give me stronger hooks",
  "Target a younger audience",
  "Make the visuals darker",
  "Make the copy more premium",
];

type MessageRow = {
  id: string;
  role: string;
  content: string;
  actions: unknown;
  created_at: string;
};

/**
 * Ask SnapBrief: natural-language campaign control. Persists the conversation,
 * applies real changes server-side and refreshes the affected data.
 */
export function AskSnapBrief({ campaignId }: { campaignId: string }) {
  const queryClient = useQueryClient();
  const fetchMessages = useServerFn(listCampaignMessages);
  const ask = useServerFn(askSnapBrief);

  const [input, setInput] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const messagesQuery = useQuery({
    queryKey: ["campaign-messages", campaignId],
    queryFn: () => fetchMessages({ data: { id: campaignId } }),
  });

  const mutation = useMutation({
    mutationFn: (instruction: string) => ask({ data: { id: campaignId, instruction } }),
    onSuccess: async (result) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["campaign-messages", campaignId] }),
        queryClient.invalidateQueries({ queryKey: ["campaign", campaignId] }),
        queryClient.invalidateQueries({ queryKey: ["campaigns"] }),
        queryClient.invalidateQueries({ queryKey: ["assets", campaignId] }),
        queryClient.invalidateQueries({ queryKey: ["next-steps", campaignId] }),
      ]);
      toast.success(
        result.updatedSections.length
          ? `Updated ${result.updatedSections.length} section(s)`
          : "SnapBrief applied your instruction",
      );
      textareaRef.current?.focus();
    },
    onError: async (error: Error) => {
      await queryClient.invalidateQueries({ queryKey: ["campaign-messages", campaignId] });
      toast.error("Could not apply that", { description: error.message });
    },
  });

  const messages = (messagesQuery.data ?? []) as MessageRow[];
  const pending = mutation.isPending;

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length, pending]);

  const submit = () => {
    const value = input.trim();
    if (value.length < 2 || pending) return;
    setInput("");
    mutation.mutate(value);
  };

  return (
    <section className="card-surface flex flex-col p-5" aria-labelledby="ask-snapbrief-heading">
      <div className="flex items-center justify-between gap-3">
        <h2 id="ask-snapbrief-heading" className="flex items-center gap-2 text-sm font-semibold">
          <MessagesSquare className="size-4 text-primary" /> Ask SnapBrief
        </h2>
        <span className="text-xs text-muted-foreground">Changes are applied to this campaign</span>
      </div>

      <div
        ref={scrollRef}
        className="mt-4 max-h-96 min-h-40 space-y-3 overflow-y-auto rounded-xl border border-border bg-background/60 p-3"
      >
        {messagesQuery.isLoading ? (
          <>
            <Skeleton className="h-12 rounded-lg" />
            <Skeleton className="h-16 rounded-lg" />
          </>
        ) : messagesQuery.isError ? (
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <p className="text-destructive">
              {(messagesQuery.error as Error).message || "Could not load the conversation."}
            </p>
            <Button size="sm" variant="outline" onClick={() => messagesQuery.refetch()}>
              Try again
            </Button>
          </div>
        ) : messages.length === 0 ? (
          <div className="py-6 text-center">
            <p className="text-sm font-medium">Tell SnapBrief what to change.</p>
            <p className="mx-auto mt-1 max-w-sm text-xs text-muted-foreground">
              Plain language works. SnapBrief updates the creative direction and rewrites the
              sections that are affected — and tells you exactly what it changed.
            </p>
          </div>
        ) : (
          messages.map((message) => {
            const failed =
              typeof message.actions === "object" &&
              message.actions !== null &&
              (message.actions as { failed?: boolean }).failed === true;
            const isUser = message.role === "user";
            return (
              <div
                key={message.id}
                className={cn("flex", isUser ? "justify-end" : "justify-start")}
              >
                <div
                  className={cn(
                    "max-w-[85%] rounded-xl px-3 py-2 text-sm",
                    isUser
                      ? "bg-primary text-primary-foreground"
                      : failed
                        ? "border border-destructive/30 bg-destructive/5 text-foreground"
                        : "border border-border bg-card text-foreground",
                  )}
                >
                  {!isUser && failed && (
                    <span className="mb-1 flex items-center gap-1 text-xs font-semibold text-destructive">
                      <AlertTriangle className="size-3" /> Not applied
                    </span>
                  )}
                  <p className="whitespace-pre-wrap">{message.content}</p>
                </div>
              </div>
            );
          })
        )}
        {pending && (
          <div className="flex justify-start">
            <div className="flex items-center gap-2 rounded-xl border border-border bg-card px-3 py-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" /> Applying your change…
            </div>
          </div>
        )}
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        {EXAMPLES.map((example) => (
          <button
            key={example}
            type="button"
            disabled={pending}
            onClick={() => {
              setInput(example);
              textareaRef.current?.focus();
            }}
            className="rounded-full border border-border px-3 py-1 text-xs text-muted-foreground transition-colors hover:border-ring hover:text-foreground disabled:opacity-50"
          >
            {example}
          </button>
        ))}
      </div>

      <div className="mt-3 flex items-end gap-2">
        <Textarea
          ref={textareaRef}
          rows={2}
          value={input}
          disabled={pending}
          aria-label="Instruction for SnapBrief"
          placeholder="e.g. Make the copy more premium and rewrite the ad hooks"
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              submit();
            }
          }}
        />
        <Button
          onClick={submit}
          disabled={pending || input.trim().length < 2}
          aria-label="Send instruction"
        >
          {pending ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <CornerDownLeft className="size-4" />
          )}
        </Button>
      </div>
    </section>
  );
}
