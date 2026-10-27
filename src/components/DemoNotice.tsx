import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { FlaskConical } from "lucide-react";

/** Honest labelling for content produced without a live AI provider. */
export function DemoBadge({ className }: { className?: string }) {
  return (
    <Badge
      variant="outline"
      className={cn("border-accent/60 bg-accent/15 text-accent-foreground", className)}
    >
      <FlaskConical className="size-3" />
      Demo data
    </Badge>
  );
}

export function DemoNotice({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "flex items-start gap-3 rounded-xl border border-accent/50 bg-accent/10 p-4 text-sm",
        className,
      )}
    >
      <FlaskConical className="mt-0.5 size-4 shrink-0 text-accent-foreground" />
      <p className="text-foreground/90">
        <span className="font-semibold">This is demo data, not live AI output.</span> No AI provider
        key is configured for this workspace, so SnapBrief filled the campaign with clearly labelled
        placeholder content derived from your brief. Add a provider key to generate live campaigns.
      </p>
    </div>
  );
}
