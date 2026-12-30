import type { CampaignSection } from "@/lib/campaign-schema";
import { runCampaignChecks } from "@/lib/optimisation/checks";

export function CampaignChecksPanel({ sections }: { sections: CampaignSection[] }) {
  const checks = runCampaignChecks(sections);
  return (
    <section className="card-surface p-5" aria-labelledby="checks-heading">
      <h2 id="checks-heading" className="text-sm font-semibold">
        Campaign checks
      </h2>
      <p className="mt-1 text-xs text-muted-foreground">
        Automated checks on your campaign content. These are content checks, not performance predictions.
      </p>
      {checks.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">No issues found.</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {checks.map((check) => (
            <li
              key={check.id}
              className="rounded-lg border border-border bg-card p-3 text-sm"
            >
              <span className="font-semibold">{check.section}:</span> {check.message}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
