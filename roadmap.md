# Sections 29–36 finish + QA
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
