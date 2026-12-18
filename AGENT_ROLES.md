# SnapBrief multi-agent roles

Read AGENTS.md first. Its rules always win. Never rewrite pushed history, never commit secrets, never publish.

## Rules for every agent
1. Work ONLY in your own worktree and branch. Never commit to `main`.
2. Edit ONLY the files you own (below). Need a change elsewhere? Stop and write it under "REQUESTS" at the end of your reply, so the owner or the reviewer can do it.
3. Never hand-edit `src/routeTree.gen.ts` or `src/integrations/supabase/types.ts` (generated).
4. Never fake data. Demo output must be labelled as demo. No invented testimonials or stats.
5. Keep keys server-side. Never print or commit real keys.
6. Before saying a task is done: `bun test` (or `npm test`) passes, `npx tsc --noEmit` is clean, `npx vite build` succeeds. Report the exact commands and results.
7. Say what you VERIFIED by running it versus what you only READ in the code.
8. Small commits, clear messages. Do not run `prettier --write .` on the whole repo.

## Roles

| Agent | Branch / worktree | Owns | First tasks |
|---|---|---|---|
| core (Antigravity) | agent/core, ../snap-core | src/routes/_authenticated/campaigns.new.tsx, src/lib/campaign-schema.ts, src/lib/draft-save.ts, src/lib/campaigns.functions.ts, src/hooks/useAuth.ts, src/integrations/supabase/* (except types.ts), src/routes/auth.tsx, src/routes/_authenticated/route.tsx | 1) Review step: list EVERY failing field and let the user jump to its step. 2) Auth hydration mismatch on protected routes. 3) Sign-in/out/refresh/redirect checks. |
| providers (OpenCode + Nemotron) | agent/providers, ../snap-providers | src/lib/ai/*, src/lib/providers/*, src/lib/platform*.ts, src/lib/assets.functions.ts, src/lib/sections.functions.ts, src/lib/director.functions.ts, src/lib/lab.functions.ts, src/routes/_authenticated/providers.tsx, studio.$id.tsx | Verify text generation, then image, video, voice, research, music one at a time. Clear errors, honest "not configured" and demo labels. |
| quality (Kilo) | agent/quality, ../snap-quality | all *.test.ts, src/lib/export.ts, src/components/business-twin/*, src/lib/business-twin*.ts, src/routes/_authenticated/{business-twin,director.$id,lab.$id,platforms.$id}.tsx, .gitignore, .env.example | Fix lint errors in owned files, add tests for export and comparison, untrack `.env` (`git rm --cached .env`) and add `.env.example`. |
| ui (Cline + free model) | agent/ui, ../snap-ui | src/routes/index.tsx, dashboard.tsx, brand-kit.tsx, settings.tsx, campaigns.$id.tsx, src/components/app/*, src/components/campaign/*, src/components/workspace/*, src/styles.css | Mobile layout, loading/empty/error states, version history UI, A/B/C comparison UI, export button flow. |
| reviewer (Claude) | none | package.json, supabase/migrations, drizzle/*, AGENTS.md, this file | Review branches, resolve shared-file requests, integration testing notes. |

## Merge order (one at a time, tests green before each)
1. quality (cleanup, least risk)  2. core  3. providers  4. ui
After each merge, every other agent runs `git rebase main` on its branch.

## Definition of done per feature
A feature is DONE only when someone ran it end to end with real data (not mock) and wrote down: steps, expected result, actual result.

## Starter prompt (paste into each agent, fill in ROLE)
You are the ROLE agent for SnapBrief, an existing app. Do not restart or rebuild it. Read AGENTS.md and AGENT_ROLES.md. Work only in this worktree and branch, edit only the files your role owns, and report requests for other files instead of editing them. Start with your first tasks from the table. For each task: inspect the code, state what is wrong with evidence, make the smallest fix, run tests/typecheck/build, and report VERIFIED vs READ-ONLY findings. Never commit secrets or touch main.
