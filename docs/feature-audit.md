# Feature Audit: Unconfirmed Features

Scope: read-only inspection of `src/` and `src/integrations/supabase/types.ts` on branch `agent/quality`. No code, database or package changes were made. Each feature is assessed as **working**, **partial**, or **missing**, with files as evidence, what a user would see, and the smallest next step.

> Everything below is static analysis. I could not exercise any of this in a browser, so runtime behaviour, live network calls and visual output are unverified.

---

## 1. Product catalogue

**Verdict: partial** (product data exists per campaign, but there is no catalogue/bulk product feature)

**What exists**
- `src/lib/campaign-schema.ts:52-92` — `productSchema` defines a structured product per brief: name, description, category, price, benefits, features, targetAudience, brandName, sellingPoint, brandTone, cta. `campaignBriefSchema` embeds it (`:208`).
- `src/lib/intelligence-schema.ts:10-27` — `productIntelligenceSchema` stores analysed product intelligence (identity, positioning, etc.).
- `src/lib/director.functions.ts:12-36` — `runProductIntelligence` / `saveProductIntelligence`; `saveProductBasics` (`:507+`) writes name/description/URL into the campaign `product` JSON.

**What a user would see**
- While creating/editing a campaign, the brief form captures one product's name, description, category, price, benefits, features, audience and tone. Product intelligence can be run and saved against that campaign.
- There is no list/library of products, no way to create, tag or reuse multiple products, and no catalogue page. Product data is scoped to a single campaign (keyed by `campaigns.user_id` and stored in `product`/`intelligence` JSON).

**Smallest next step**
- Decide the intent: if a catalogue is required, add a `products` table keyed by `user_id` and wire a selector into `campaigns.new.tsx`/brief editing; if only per-campaign product data is intended, document it as such so the gap is not mistaken for a missing feature.

---

## 2. Trend research

**Verdict: partial** (a "competitor research" tool exists; no trend/market-trend research)

**What exists**
- `src/routes/_authenticated/research.tsx` — a "Competitor research" page that accepts up to `MAX_URLS` URLs, validates them (`validateResearchUrls`), and calls `researchUrls`.
- `src/lib/research/research.functions.ts:12` — `researchUrls` server function.
- `src/lib/research/research.server.ts` — bounded fetching (`MAX_PAGE_BYTES`, `FETCH_TIMEOUT_MS`, `MAX_REDIRECTS`, capped text/fact sizes), hostname/redirect safety checks (`assertSafeHost`), extraction of `ResearchFact[]` each labelled `researched` with a source URL.

**What a user would see**
- A "Competitor research" page: enter 1–n public URLs, press Research, and see extracted facts, each with a "researched" badge and a source link; failed fetches are listed with errors.
- This is competitor/URL fact-gathering. There is no market-trend, search-trend, seasonality or platform-trend data source, and no trend analytics.

**Smallest next step**
- Confirm intent. If "trend research" means competitor/URL research, this is largely present and the next step is a browser pass. If real trend data is required, add a trend data source/integration and a trends view; do not treat the competitor tool as trend coverage.

---

## 3. Landing pages

**Verdict: partial** (landing copy is generated as a campaign section; there is no standalone page builder/hosting)

**What exists**
- `src/lib/campaign-schema.ts:8` — `SECTION_TYPES` includes `"landing"`, labelled "Landing Page" (`:17`).
- `src/lib/campaign-schema.ts:156-192` — `landingSchema` and `LandingContent` (headline, subheadline, 3 benefit blocks, social-proof/reassurance line, primary and secondary CTA).
- `src/lib/ai/platform.server.ts:66` and `src/lib/platform-schema.ts:47` — landing-page content requirements in the generation prompts/schema.
- `src/routes/_authenticated/campaigns.$id.tsx:611,623` — generation status mentions "landing page copy"; the landing section is editable/exported like other sections.

**What a user would see**
- During generation the app says it produces "landing page copy". The landing section appears in the campaign as editable copy (headline, benefits, CTAs) and is exportable with the rest of the campaign.
- There is no landing-page builder, live preview URL, hosting, domain or publishing step; the deliverable is campaign copy, not a deployed page.

**Smallest next step**
- Confirm intent. If copy-only is acceptable, document landing pages as "copy + export, no hosted page". If a real page is required, add a page builder/preview and a publishing/deploy adapter (keeping delivery behind the existing channel registry pattern).

---

## 4. Multi-business support

**Verdict: missing** (single business per user; no multi-business/workspace model)

**What exists**
- `src/lib/business-twin.functions.ts:18-90` — `getBusinessTwin` / `saveBusinessTwin` operate on the `business_twins` table filtered by `user_id` (`:24`) and use an upsert keyed on `user_id` (`:90`, `onConflict: "user_id"`). `src/integrations/supabase/types.ts:17-57` shows `business_twins` has `id`, `user_id`, and profile/insight JSON columns, with `business_twins_user_id_fkey`.
- `src/routes/_authenticated/business-twin.tsx` — one page/one twin loaded and saved for the current user.
- `src/integrations/supabase/types.ts:324+` — `campaigns` rows carry `user_id`; campaigns are per-user.

**What a user would see**
- One Business Twin per signed-in user (positioning, audience, competitors, market insights, evidence). Switching accounts/users would show a different twin; there is no UI to add a second business, switch between businesses, or scope campaigns/creative to a specific business entity.
- No `business_id`/workspace/portfolio concept exists in `business_twins` or `campaigns`.

**Smallest next step**
- If single-business-per-user is the intended product, document that explicitly. If multi-business is required, introduce a `businesses`/workspace entity (e.g. `businesses` + `business_members`) and change `business_twins`/`campaigns` to reference a business id, then update the functions/queries that currently key on `user_id` alone.

---

## Summary

| Feature | Verdict | Notes |
| --- | --- | --- |
| Product catalogue | partial | Per-campaign product JSON + intelligence; no catalogue/multi-product UI |
| Trend research | partial | Competitor URL fact research exists; no trend/market-trend source |
| Landing pages | partial | Landing copy generated as a section; no builder/hosting/publishing |
| Multi-business support | missing | One business twin per user (`business_twins` keyed on `user_id`) |

## What I could not verify without a browser

- Any runtime rendering, form submission, AI generation, network fetch to competitor URLs, or export/download output.
- Whether the competitor research tool reaches real pages and produces accurate facts (only the bounded-fetch logic and UI wiring were inspected).
- Supabase RLS/permissions behaviour for `business_twins`, `campaigns`, `product-images`, etc., and whether the `onConflict: "user_id"` upsert behaves as expected under live policies.
- Mobile/responsive layout and accessibility of the research and brief forms.
- Whether the intended product actually requires catalogue/trend/multi-business features; verdicts reflect what the code contains, not the product spec.
