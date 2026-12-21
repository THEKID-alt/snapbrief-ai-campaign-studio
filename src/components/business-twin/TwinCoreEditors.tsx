import {
  EvidenceStatusBadge,
  EvidenceStatusSelect,
} from "@/components/business-twin/EvidenceControls";
import { Field, TextAreaField, TextField } from "@/components/campaign/fields";
import { ListEditor } from "@/components/campaign/ListEditor";
import {
  BUSINESS_TYPES,
  BUSINESS_TYPE_LABELS,
  type BusinessType,
  type TwinAudienceProfile,
  type TwinBusinessProfile,
  type TwinPositioning,
} from "@/lib/business-twin-schema";

export function BusinessProfileEditor({
  value,
  onChange,
}: {
  value: TwinBusinessProfile;
  onChange: (next: TwinBusinessProfile) => void;
}) {
  const set = <K extends keyof TwinBusinessProfile>(key: K, next: TwinBusinessProfile[K]) =>
    onChange({ ...value, [key]: next });

  return (
    <div className="card-surface space-y-5 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold">Business &amp; Offer Identity</h2>
          <p className="text-xs text-muted-foreground">
            Core facts about your business, creator brand, offers, proof points, and boundaries.
          </p>
        </div>
        <EvidenceStatusBadge status={value.evidenceStatus} />
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <TextField
          label="Business or creator name"
          id="bt-name"
          value={value.businessName}
          onChange={(v) => set("businessName", v)}
          placeholder="e.g. Northwind Roasters"
        />
        <Field label="Business type" htmlFor="bt-type">
          <select
            id="bt-type"
            value={value.businessType}
            onChange={(e) => set("businessType", e.target.value as BusinessType)}
            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {BUSINESS_TYPES.map((type) => (
              <option key={type} value={type}>
                {BUSINESS_TYPE_LABELS[type]}
              </option>
            ))}
          </select>
        </Field>
        <TextField
          label="Category / niche"
          id="bt-category"
          value={value.category}
          onChange={(v) => set("category", v)}
          placeholder="e.g. Specialty coffee subscription"
        />
        <TextField
          label="Website"
          id="bt-website"
          value={value.website}
          onChange={(v) => set("website", v)}
          placeholder="https://..."
        />
        <TextField
          label="Brand voice"
          id="bt-voice"
          value={value.brandVoice}
          onChange={(v) => set("brandVoice", v)}
          placeholder="e.g. Direct, warm, evidence-led"
        />
        <EvidenceStatusSelect
          id="bt-business-status"
          value={value.evidenceStatus}
          onChange={(v) => set("evidenceStatus", v)}
        />
        <TextAreaField
          label="Business summary"
          id="bt-summary"
          rows={3}
          value={value.summary}
          onChange={(v) => set("summary", v)}
          className="md:col-span-2"
        />
        <TextAreaField
          label="Core value proposition"
          id="bt-value-prop"
          rows={2}
          value={value.valueProposition}
          onChange={(v) => set("valueProposition", v)}
          className="md:col-span-2"
        />
        <ListEditor
          label="Core offers / products"
          id="bt-offers"
          value={value.coreOffers}
          onChange={(v) => set("coreOffers", v.slice(0, 20))}
        />
        <ListEditor
          label="Verified proof points"
          id="bt-proof"
          value={value.proofPoints}
          onChange={(v) => set("proofPoints", v.slice(0, 20))}
          hint="Real numbers, awards, guarantees, or facts only."
        />
        <ListEditor
          label="Constraints & claims to avoid"
          id="bt-constraints"
          value={value.constraints}
          onChange={(v) => set("constraints", v.slice(0, 20))}
          hint="Compliance limits, pricing rules, or off-limits claims."
        />
      </div>
    </div>
  );
}

export function AudienceProfileEditor({
  value,
  onChange,
}: {
  value: TwinAudienceProfile;
  onChange: (next: TwinAudienceProfile) => void;
}) {
  const set = <K extends keyof TwinAudienceProfile>(key: K, next: TwinAudienceProfile[K]) =>
    onChange({ ...value, [key]: next });

  return (
    <div className="card-surface space-y-5 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold">Audience &amp; Customer Intelligence</h2>
          <p className="text-xs text-muted-foreground">
            Structured customer profile aligned with SnapBrief personas. Mark as Hypothesis until
            validated by real interviews or customer data.
          </p>
        </div>
        <EvidenceStatusBadge status={value.evidenceStatus} />
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <TextField
          label="Primary audience / persona name"
          id="bt-aud-name"
          value={value.name}
          onChange={(v) => set("name", v)}
          placeholder="e.g. Time-strapped solo founders"
        />
        <EvidenceStatusSelect
          id="bt-aud-status"
          value={value.evidenceStatus}
          onChange={(v) => set("evidenceStatus", v)}
        />
        <TextAreaField
          label="Demographics & role"
          id="bt-aud-demo"
          rows={2}
          value={value.demographics}
          onChange={(v) => set("demographics", v)}
        />
        <TextAreaField
          label="Lifestyle & day-to-day context"
          id="bt-aud-life"
          rows={2}
          value={value.lifestyle}
          onChange={(v) => set("lifestyle", v)}
        />
        <ListEditor
          label="Goals"
          id="bt-aud-goals"
          value={value.goals}
          onChange={(v) => set("goals", v)}
        />
        <ListEditor
          label="Problems & pains"
          id="bt-aud-problems"
          value={value.problems}
          onChange={(v) => set("problems", v)}
        />
        <ListEditor
          label="Motivations"
          id="bt-aud-motivations"
          value={value.motivations}
          onChange={(v) => set("motivations", v)}
        />
        <ListEditor
          label="Buying triggers"
          id="bt-aud-triggers"
          value={value.buyingTriggers}
          onChange={(v) => set("buyingTriggers", v)}
        />
        <ListEditor
          label="Common objections"
          id="bt-aud-objections"
          value={value.objections}
          onChange={(v) => set("objections", v)}
        />
        <ListEditor
          label="Desired outcomes"
          id="bt-aud-outcomes"
          value={value.desiredOutcomes}
          onChange={(v) => set("desiredOutcomes", v)}
        />
        <ListEditor
          label="Where they spend time"
          id="bt-aud-channels"
          value={value.whereTheySpendTime}
          onChange={(v) => set("whereTheySpendTime", v)}
        />
      </div>
    </div>
  );
}

export function PositioningEditor({
  value,
  onChange,
}: {
  value: TwinPositioning;
  onChange: (next: TwinPositioning) => void;
}) {
  const set = <K extends keyof TwinPositioning>(key: K, next: TwinPositioning[K]) =>
    onChange({ ...value, [key]: next });

  return (
    <div className="card-surface space-y-5 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold">Positioning &amp; Messaging Rules</h2>
          <p className="text-xs text-muted-foreground">
            How you stand apart from alternatives and the exact language rules campaigns must
            follow.
          </p>
        </div>
        <EvidenceStatusBadge status={value.evidenceStatus} />
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <TextAreaField
          label="Positioning statement"
          id="bt-pos-stmt"
          rows={3}
          value={value.positioningStatement}
          onChange={(v) => set("positioningStatement", v)}
          className="md:col-span-2"
        />
        <TextField
          label="Unique selling proposition (USP)"
          id="bt-pos-usp"
          value={value.usp}
          onChange={(v) => set("usp", v)}
        />
        <EvidenceStatusSelect
          id="bt-pos-status"
          value={value.evidenceStatus}
          onChange={(v) => set("evidenceStatus", v)}
        />
        <TextAreaField
          label="Brand promise"
          id="bt-pos-promise"
          rows={2}
          value={value.brandPromise}
          onChange={(v) => set("brandPromise", v)}
          className="md:col-span-2"
        />
        <ListEditor
          label="Key differentiators"
          id="bt-pos-diff"
          value={value.differentiators}
          onChange={(v) => set("differentiators", v.slice(0, 20))}
        />
        <ListEditor
          label="Messaging pillars"
          id="bt-pos-pillars"
          value={value.messagingPillars}
          onChange={(v) => set("messagingPillars", v.slice(0, 15))}
        />
        <ListEditor
          label="Words & phrases to use"
          id="bt-pos-use"
          value={value.wordsToUse}
          onChange={(v) => set("wordsToUse", v.slice(0, 30))}
        />
        <ListEditor
          label="Words & phrases to avoid"
          id="bt-pos-avoid"
          value={value.wordsToAvoid}
          onChange={(v) => set("wordsToAvoid", v.slice(0, 30))}
        />
      </div>
    </div>
  );
}
