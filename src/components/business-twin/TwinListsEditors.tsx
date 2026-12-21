import {
  EvidenceStatusBadge,
  EvidenceStatusSelect,
  SourcePicker,
} from "@/components/business-twin/EvidenceControls";
import { Field, TextAreaField, TextField } from "@/components/campaign/fields";
import { ListEditor } from "@/components/campaign/ListEditor";
import { Button } from "@/components/ui/button";
import {
  INSIGHT_CATEGORIES,
  INSIGHT_CATEGORY_LABELS,
  SOURCE_TYPES,
  SOURCE_TYPE_LABELS,
  type InsightCategory,
  type SourceType,
  type TwinCompetitor,
  type TwinEvidenceSource,
  type TwinMarketInsight,
} from "@/lib/business-twin-schema";
import { Plus, Trash2 } from "lucide-react";

function newRecordId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Date.now().toString(36)}`;
}

export function CompetitorsEditor({
  items,
  sources,
  onChange,
}: {
  items: TwinCompetitor[];
  sources: TwinEvidenceSource[];
  onChange: (next: TwinCompetitor[]) => void;
}) {
  const add = () =>
    onChange([
      ...items,
      {
        id: newRecordId("comp"),
        name: "New competitor",
        website: "",
        positioning: "",
        messaging: "",
        pricing: "",
        strengths: [],
        weaknesses: [],
        evidenceStatus: "hypothesis",
        sourceIds: [],
        sourceNote: "",
      },
    ]);

  const update = (id: string, patch: Partial<TwinCompetitor>) =>
    onChange(items.map((item) => (item.id === id ? { ...item, ...patch } : item)));

  const remove = (id: string) => onChange(items.filter((item) => item.id !== id));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          Record known competitors and mark whether each entry is verified/researched or an
          unverified hypothesis. SnapBrief does not scrape competitor sites automatically.
        </p>
        <Button type="button" size="sm" onClick={add} disabled={items.length >= 40}>
          <Plus className="size-4" /> Add competitor
        </Button>
      </div>

      {items.length === 0 ? (
        <div className="card-surface p-8 text-center">
          <p className="text-sm font-medium">No competitors added yet</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Add direct or indirect competitors so future campaigns differentiate honestly.
          </p>
        </div>
      ) : (
        items.map((comp, index) => (
          <div key={comp.id} className="card-surface space-y-4 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold">
                  {comp.name || `Competitor ${index + 1}`}
                </span>
                <EvidenceStatusBadge status={comp.evidenceStatus} />
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => remove(comp.id)}
                aria-label={`Remove competitor ${comp.name || index + 1}`}
              >
                <Trash2 className="size-4 text-destructive" /> Remove
              </Button>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <TextField
                label="Competitor name"
                id={`comp-name-${comp.id}`}
                value={comp.name}
                required
                onChange={(name) => update(comp.id, { name })}
              />
              <TextField
                label="Website / listing URL"
                id={`comp-url-${comp.id}`}
                value={comp.website}
                placeholder="https://example.com"
                onChange={(website) => update(comp.id, { website })}
              />
              <EvidenceStatusSelect
                id={`comp-status-${comp.id}`}
                value={comp.evidenceStatus}
                onChange={(evidenceStatus) => update(comp.id, { evidenceStatus })}
              />
              <TextField
                label="Observed pricing"
                id={`comp-price-${comp.id}`}
                value={comp.pricing}
                placeholder="e.g. $49/mo starter tier"
                onChange={(pricing) => update(comp.id, { pricing })}
              />
              <TextAreaField
                label="Positioning"
                id={`comp-pos-${comp.id}`}
                rows={2}
                value={comp.positioning}
                onChange={(positioning) => update(comp.id, { positioning })}
              />
              <TextAreaField
                label="Core messaging"
                id={`comp-msg-${comp.id}`}
                rows={2}
                value={comp.messaging}
                onChange={(messaging) => update(comp.id, { messaging })}
              />
              <ListEditor
                label="Strengths"
                id={`comp-str-${comp.id}`}
                value={comp.strengths}
                onChange={(strengths) => update(comp.id, { strengths })}
              />
              <ListEditor
                label="Weaknesses / gaps"
                id={`comp-weak-${comp.id}`}
                value={comp.weaknesses}
                onChange={(weaknesses) => update(comp.id, { weaknesses })}
              />
              <TextField
                label="Source note"
                id={`comp-note-${comp.id}`}
                value={comp.sourceNote}
                placeholder="Where this observation came from"
                onChange={(sourceNote) => update(comp.id, { sourceNote })}
                className="md:col-span-2"
              />
            </div>

            <SourcePicker
              sources={sources}
              selectedIds={comp.sourceIds}
              onChange={(sourceIds) => update(comp.id, { sourceIds })}
              idPrefix={comp.id}
            />
          </div>
        ))
      )}
    </div>
  );
}

export function MarketInsightsEditor({
  items,
  sources,
  onChange,
}: {
  items: TwinMarketInsight[];
  sources: TwinEvidenceSource[];
  onChange: (next: TwinMarketInsight[]) => void;
}) {
  const add = () =>
    onChange([
      ...items,
      {
        id: newRecordId("ins"),
        category: "opportunity",
        title: "New market insight",
        detail: "",
        evidenceStatus: "hypothesis",
        sourceIds: [],
        sourceNote: "",
      },
    ]);

  const update = (id: string, patch: Partial<TwinMarketInsight>) =>
    onChange(items.map((item) => (item.id === id ? { ...item, ...patch } : item)));

  const remove = (id: string) => onChange(items.filter((item) => item.id !== id));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          Capture market trends, recurring customer pains, objections, and channel observations.
        </p>
        <Button type="button" size="sm" onClick={add} disabled={items.length >= 60}>
          <Plus className="size-4" /> Add insight
        </Button>
      </div>

      {items.length === 0 ? (
        <div className="card-surface p-8 text-center">
          <p className="text-sm font-medium">No market insights recorded yet</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Log verified learnings from customers or working hypotheses to test in campaigns.
          </p>
        </div>
      ) : (
        items.map((insight, index) => (
          <div key={insight.id} className="card-surface space-y-4 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-md bg-secondary px-2 py-0.5 text-xs font-medium text-secondary-foreground">
                  {INSIGHT_CATEGORY_LABELS[insight.category]}
                </span>
                <span className="text-sm font-semibold">
                  {insight.title || `Insight ${index + 1}`}
                </span>
                <EvidenceStatusBadge status={insight.evidenceStatus} />
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => remove(insight.id)}
                aria-label={`Remove insight ${insight.title || index + 1}`}
              >
                <Trash2 className="size-4 text-destructive" /> Remove
              </Button>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <TextField
                label="Insight title"
                id={`ins-title-${insight.id}`}
                value={insight.title}
                required
                onChange={(title) => update(insight.id, { title })}
              />
              <Field label="Category" htmlFor={`ins-cat-${insight.id}`}>
                <select
                  id={`ins-cat-${insight.id}`}
                  value={insight.category}
                  onChange={(event) =>
                    update(insight.id, { category: event.target.value as InsightCategory })
                  }
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {INSIGHT_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {INSIGHT_CATEGORY_LABELS[cat]}
                    </option>
                  ))}
                </select>
              </Field>
              <EvidenceStatusSelect
                id={`ins-status-${insight.id}`}
                value={insight.evidenceStatus}
                onChange={(evidenceStatus) => update(insight.id, { evidenceStatus })}
              />
              <TextField
                label="Source note"
                id={`ins-note-${insight.id}`}
                value={insight.sourceNote}
                placeholder="e.g. Mentioned in 4 of 6 discovery calls"
                onChange={(sourceNote) => update(insight.id, { sourceNote })}
              />
              <TextAreaField
                label="Detail"
                id={`ins-detail-${insight.id}`}
                rows={3}
                value={insight.detail}
                onChange={(detail) => update(insight.id, { detail })}
                className="md:col-span-2"
              />
            </div>

            <SourcePicker
              sources={sources}
              selectedIds={insight.sourceIds}
              onChange={(sourceIds) => update(insight.id, { sourceIds })}
              idPrefix={insight.id}
            />
          </div>
        ))
      )}
    </div>
  );
}

export function EvidenceSourcesEditor({
  items,
  citationCounts,
  onChange,
}: {
  items: TwinEvidenceSource[];
  citationCounts: Record<string, number>;
  onChange: (next: TwinEvidenceSource[]) => void;
}) {
  const add = () =>
    onChange([
      ...items,
      {
        id: newRecordId("src"),
        title: "New evidence source",
        sourceType: "owner_verified",
        url: "",
        summary: "",
        excerpt: "",
        verifiedAt: new Date().toISOString().slice(0, 10),
        evidenceStatus: "verified",
      },
    ]);

  const update = (id: string, patch: Partial<TwinEvidenceSource>) =>
    onChange(items.map((item) => (item.id === id ? { ...item, ...patch } : item)));

  const remove = (id: string) => onChange(items.filter((item) => item.id !== id));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          Store real proof — customer interviews, reviews, analytics notes, or public URLs — and
          link them to competitors and market insights.
        </p>
        <Button type="button" size="sm" onClick={add} disabled={items.length >= 80}>
          <Plus className="size-4" /> Add evidence source
        </Button>
      </div>

      {items.length === 0 ? (
        <div className="card-surface p-8 text-center">
          <p className="text-sm font-medium">No evidence sources stored yet</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Adding explicit sources keeps verified facts distinct from assumptions across campaigns.
          </p>
        </div>
      ) : (
        items.map((source, index) => {
          const cited = citationCounts[source.id] ?? 0;
          return (
            <div key={source.id} className="card-surface space-y-4 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold">
                    {source.title || `Source ${index + 1}`}
                  </span>
                  <EvidenceStatusBadge status={source.evidenceStatus} />
                  <span className="rounded-md bg-secondary px-2 py-0.5 text-xs text-secondary-foreground">
                    Cited by {cited} {cited === 1 ? "record" : "records"}
                  </span>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => remove(source.id)}
                  aria-label={`Remove source ${source.title || index + 1}`}
                >
                  <Trash2 className="size-4 text-destructive" /> Remove
                </Button>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <TextField
                  label="Source title"
                  id={`src-title-${source.id}`}
                  value={source.title}
                  required
                  onChange={(title) => update(source.id, { title })}
                />
                <Field label="Source type" htmlFor={`src-type-${source.id}`}>
                  <select
                    id={`src-type-${source.id}`}
                    value={source.sourceType}
                    onChange={(event) =>
                      update(source.id, { sourceType: event.target.value as SourceType })
                    }
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {SOURCE_TYPES.map((type) => (
                      <option key={type} value={type}>
                        {SOURCE_TYPE_LABELS[type]}
                      </option>
                    ))}
                  </select>
                </Field>
                <EvidenceStatusSelect
                  id={`src-status-${source.id}`}
                  value={source.evidenceStatus}
                  onChange={(evidenceStatus) => update(source.id, { evidenceStatus })}
                />
                <TextField
                  label="Date verified (YYYY-MM-DD)"
                  id={`src-date-${source.id}`}
                  value={source.verifiedAt}
                  placeholder="2026-12-02"
                  onChange={(verifiedAt) => update(source.id, { verifiedAt })}
                />
                <TextField
                  label="Reference URL (optional)"
                  id={`src-url-${source.id}`}
                  value={source.url}
                  placeholder="https://..."
                  onChange={(url) => update(source.id, { url })}
                  className="md:col-span-2"
                />
                <TextAreaField
                  label="Summary"
                  id={`src-summary-${source.id}`}
                  rows={2}
                  value={source.summary}
                  onChange={(summary) => update(source.id, { summary })}
                />
                <TextAreaField
                  label="Direct quote / excerpt"
                  id={`src-excerpt-${source.id}`}
                  rows={2}
                  value={source.excerpt}
                  onChange={(excerpt) => update(source.id, { excerpt })}
                />
              </div>
            </div>
          );
        })
      )}
    </div>
  );
}
