import { Field } from "@/components/campaign/fields";
import {
  EVIDENCE_STATUSES,
  EVIDENCE_STATUS_META,
  isGroundedStatus,
  type EvidenceStatus,
  type TwinEvidenceSource,
} from "@/lib/business-twin-schema";
import { cn } from "@/lib/utils";
import { AlertCircle, CheckCircle2, FileCheck2, Sparkles } from "lucide-react";

/** Visual badge separating grounded evidence from unverified hypotheses/AI assumptions. */
export function EvidenceStatusBadge({
  status,
  className,
}: {
  status: EvidenceStatus;
  className?: string;
}) {
  const meta = EVIDENCE_STATUS_META[status];
  const grounded = isGroundedStatus(status);

  const Icon =
    status === "verified"
      ? CheckCircle2
      : status === "researched"
        ? FileCheck2
        : status === "ai_assumption"
          ? Sparkles
          : AlertCircle;

  return (
    <span
      title={meta.description}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium",
        grounded
          ? "border-primary/30 bg-primary/10 text-primary"
          : "border-border bg-muted text-muted-foreground",
        className,
      )}
    >
      <Icon className="size-3.5 shrink-0" />
      {meta.shortLabel}
    </span>
  );
}

export function EvidenceStatusSelect({
  id,
  value,
  onChange,
  label = "Evidence status",
}: {
  id: string;
  value: EvidenceStatus;
  onChange: (next: EvidenceStatus) => void;
  label?: string;
}) {
  return (
    <Field label={label} htmlFor={id} hint={EVIDENCE_STATUS_META[value].description}>
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value as EvidenceStatus)}
        className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {EVIDENCE_STATUSES.map((status) => (
          <option key={status} value={status}>
            {EVIDENCE_STATUS_META[status].label}
          </option>
        ))}
      </select>
    </Field>
  );
}

export function SourcePicker({
  sources,
  selectedIds,
  onChange,
  idPrefix,
}: {
  sources: TwinEvidenceSource[];
  selectedIds: string[];
  onChange: (next: string[]) => void;
  idPrefix: string;
}) {
  if (sources.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-border px-3 py-2 text-xs text-muted-foreground">
        No evidence sources recorded yet. Add a source in the Evidence &amp; Sources tab to link
        proof here.
      </p>
    );
  }

  const toggle = (sourceId: string) => {
    if (selectedIds.includes(sourceId)) {
      onChange(selectedIds.filter((id) => id !== sourceId));
    } else {
      onChange([...selectedIds, sourceId]);
    }
  };

  return (
    <div className="space-y-2">
      <span className="block text-sm font-medium">Linked evidence sources</span>
      <div className="flex flex-wrap gap-2">
        {sources.map((source) => {
          const checked = selectedIds.includes(source.id);
          return (
            <label
              key={source.id}
              htmlFor={`${idPrefix}-src-${source.id}`}
              className={cn(
                "inline-flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs transition-colors",
                checked
                  ? "border-primary bg-primary/10 text-foreground"
                  : "border-border bg-background text-muted-foreground hover:border-ring",
              )}
            >
              <input
                id={`${idPrefix}-src-${source.id}`}
                type="checkbox"
                checked={checked}
                onChange={() => toggle(source.id)}
                className="accent-primary"
              />
              <span className="max-w-52 truncate font-medium">{source.title}</span>
              <EvidenceStatusBadge status={source.evidenceStatus} />
            </label>
          );
        })}
      </div>
    </div>
  );
}
