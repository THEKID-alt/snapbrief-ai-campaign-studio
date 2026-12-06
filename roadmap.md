# Sections 29–36 finish + QA
## Original MVP verification — 2026-12-06, baseline 02eabc6
- [x] Baseline clean working tree inspected; existing edits preserved.
- [x] Full tests: baseline 46 pass / 1 fail; after fixes 54 pass / 0 fail across 8 files.
- [x] Fixed repeated hashtag prefixes; all eight platform format tests pass.
- [x] Fixed save completion discarding later edits in Director, workspace and Creative Bible; preserved adaptation hashtag typing; isolated Director/Lab/Platforms by campaign; blocked overlapping destructive operations and section switching while busy.
- [x] Added regression coverage for save reconciliation and generation/manual/rework variation validation.
- [x] Source reviewed: Persona save/reset/regenerate, Director save/regenerate/navigation, Lab generation/save/rework/navigation, Platforms generate/improve/save/navigation, workspace edits/save/version restore, wizard draft/generation, authenticated server ownership, normalization and legacy dimension-note defaults.
- [x] Public browser checks: landing/sign-in navigation, six protected-route redirects, mobile 390px with no horizontal overflow; no failed app HTTP requests.
- [ ] Browser found auth hydration mismatch on protected-route redirects; not resolved or retested before credits ran out.
- [ ] Disposable campaign workflow blocked: test-account session command rejected; no campaign data created or modified, no live AI called, provider configuration not verified.
- [ ] Full lint launched but no completed result available; changed-file formatting still needs verification.
- [ ] Latest automated report was build OK before required package update; corrected root error-boundary prop typing after update. Final automated validation pending; separate manual typecheck/production build not run because environment instructions prohibit them.
- [ ] Final tests/lint/browser regression and commit pending available credits; MVP not declared complete.

- [ ] Compare available master specification with current tools; report unavailable source text as a blocker.
- [ ] Enforce 4–10 generated variations and protect unsaved variation/persona edits.
- [ ] Complete health/consistency details and platform editing controls.
- [ ] Verify focused tests, lint and signed-in read-only routes; inspect automated build/typecheck reports.
- [x] Wire Make It Better + version history/restore in workspace.
- [x] Wire adaptation improve and comparison delete.
- [x] Campaign nav on workspace and studio.
- [x] Apply parent-campaign ownership policies.
- [x] Live Director QA on a disposable campaign: production plan, 13 field controls, real suggestion Discard and unsaved Apply; saved plan and pre-existing campaigns unchanged; QA campaign deleted.

## A/B/C completion — 2026-10-31 (baseline b171924c)
- [x] Complete optional C picker, A/B/C/undecided preference controls, pending/error states, duplicate-option blocking, and clearing C resets its preference to undecided.
- [x] Share strict UI/server write validation: require nonempty A/B, distinct selected IDs, and C present before preferring C.
- [x] Render saved C preferences and labels; default missing C fields in older A/B records; display the creative-hypothesis/no-measured-performance disclaimer.
- [x] Resolve variation IDs and labels from the authenticated owner's campaign; reject unavailable variations, missing update targets, and corrupt history instead of silently erasing it. Existing identity/creation timestamps survive updates.
- [x] Regression coverage for all eight platform IDs, native format briefs, A/B/C save round-trips, legacy A/B defaults, validation, history preservation, campaign variation membership, metric stripping, and 4–10 variation limits.
- [x] Full test suite: `bun test` PASS — 30 tests, 4 files, 0 failures. Focused run also PASS — 30/30.
- [x] Scoped ESLint PASS — 0 errors/warnings across six changed feature/test files.
- [ ] Full ESLint FAIL — 496 pre-existing formatting errors in generated `previewAuthStorage.ts` and `types.ts`, plus 7 existing warnings in UI components/dashboard. Generated files intentionally not edited; no errors from this stage remain.
- [x] Automated validation report PASS — latest available `/tmp/observability/build-errors.log` entry at 18:53:21 UTC reads `build OK`, with no reported TypeScript errors.
- [ ] Standalone TypeScript and production-build command results NOT VERIFIED — environment instructions prohibit manually running project builds/typechecks; only the automated aggregate report is available, not a separate production `vite build` transcript.
- [x] Signed-in existing campaign lab route and comparison disclaimer render on desktop/mobile; initial page had 0 console/page errors and mobile horizontal overflow was false. No generation, save, delete, or campaign data writes performed.
- [ ] Live populated A/B/C control/save workflow BLOCKED — inspected available campaign links read-only; none had existing variations. No fabricated variations or new campaign data introduced. Schema/save helper behavior is tested, but a hosted save/read-back is not verified.
- [ ] Broader read-only navigation emitted one React console warning about a state update before mounting; not reproduced on the initial lab page and not attributed to this stage. No page exceptions observed. Follow-up diagnosis remains outside this narrowly scoped comparison change.
- [x] Diff against requested revision reviewed: only comparison UI/validation/save logic, shared platform enum, focused tests, architecture rule, and this roadmap; no unrelated redesign, generated-file edits, migrations, or Sections 37+ work.

## Core MVP campaign-generation flow — 2026-11-26
- [x] Add brand name and main selling point fields to the campaign wizard, prefilled from Brand Kit, plus "Save draft for later" and honest AI provider setup status on Review.
- [x] Add per-asset regeneration (`regenerateCampaignAsset`) for individual ad variations and social posts with version snapshotting and coherent strategy/sibling context.
- [x] Group workspace assets by channel with per-channel asset counts, unsaved-edit indicators, multi-channel "Save all edits", and clear empty, loading, and error states.
- [x] Add `src/lib/channels/registry.ts` channel registry and planned `whatsapp_business` distribution adapter boundary (no fake credentials or messaging UI).
- [x] Core MVP end-to-end hardening & QA (2026-11-29):
  - Snapshot previous section content into `campaign_section_versions` before full-section regeneration (`regenerateCampaignSection`), and sync `campaigns.updated_at` and `campaigns.is_demo` across section regeneration, asset regeneration, Make it better, and version restore.
  - Isolate workspace draft state per campaign ID (`key={id}`), warn on `beforeunload` with unsaved edits, invalidate `["campaigns"]`, `["profile"]`, and `["section-versions"]` queries consistently, clear Make-it-better instruction on tab switch, add version-history retry, track attached wizard image paths incrementally, and fix dashboard `useMemo` warning + brand/product search.
  - Automated build: `build OK` (`/tmp/observability/build-errors.log`).
  - Tests: `bun test` PASS — 34/34 across 5 files.
  - Scoped ESLint (6 changed files): 0 errors, 0 warnings.
  - Live Playwright E2E on disposable `QA — End-to-End MVP Flow`: create -> live AI generate -> edit Strategy & Ads -> Save all edits (2) -> regenerate Ad variation 1 -> verify `regenerate-asset` snapshot in Version history -> reload persistence -> dashboard brand search & reopen -> delete QA campaign (0 page errors, 0 HTTP errors; 1 pre-existing React dev console warning during navigation; existing user campaigns untouched).
