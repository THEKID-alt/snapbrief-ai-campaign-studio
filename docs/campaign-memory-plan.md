# Campaign Memory Design Plan

## 1. Purpose & What SnapBrief Should Remember

SnapBrief already persists two workspace-level knowledge layers:
- **Brand Kit** (`profiles.brand_kit`): static brand identity (name, colours, typography, tone, words to use/avoid).
- **Business Twin** (`public.business_twins`): workspace-level business, audience, positioning, competitor, and market-insight records with explicit `verified`/`researched` vs `hypothesis`/`ai_assumption` separation.

**Campaign Memory** adds the missing *cross-campaign learning* layer: durable takeaways from what the user actually chose, edited, compared, and saw perform across prior campaigns so new campaigns start smarter without repeating past mistakes.

### Memory Categories
Each memory entry has a `category`, `content`, `status` (`active` | `archived`), `confidence` (`user_confirmed` | `observed` | `inferred`), and optional `source_campaign_id`:

1. **Winning angles & hooks (`winning_angle`)**
   - Angles, value propositions, or hooks that the user selected in A/B/C comparisons (`campaign_comparisons`), promoted to final copy, or marked as high-performing in reports.
2. **Copy & channel preferences (`channel_preference`)**
   - Patterns observed from user edits (e.g., prefers shorter LinkedIn posts without hashtags, direct CTA phrasing in email, specific video hook pacing).
3. **Rejected patterns & guardrails (`avoid_pattern`)**
   - Claims, clichés, formats, or framing the user repeatedly deleted, regenerated away from, or explicitly rejected.
4. **Audience & objection learnings (`audience_learning`)**
   - Objections, questions, or resonance signals surfaced from customer replies (`/replies`) or campaign retrospectives (`/report/$id`).
5. **Offer & positioning notes (`offer_note`)**
   - Proven pricing/offer framing, seasonal promos, or CTA structures worth reusing in future launches.

### What Should *Not* Be Stored in Campaign Memory
- Full generated campaign drafts or raw asset blobs (already stored per campaign).
- Unverified AI guesses presented as business facts (those belong in `business_twins` as `hypothesis`/`ai_assumption` with explicit labels).
- Secrets, credentials, PII from customer replies, or raw analytics tokens.

### Prompt Injection Boundary
- Inject only `active` memories (capped, e.g. top 12–15 most relevant/pinned entries) into `DirectorContext` via `src/lib/ai/context.server.ts`.
- Format them in a dedicated `## Campaign Memory (Learned Preferences & Past Outcomes)` block, clearly separated from Brand Kit and Business Twin verified facts so learned preferences never override explicit user brief inputs or verified Business Twin data.

---

## 2. Proposed Supabase / Drizzle Schema & Row-Level Security

Follows the existing SQL migration conventions in `drizzle/migrations/0000_campaign_child_parent_owner_guards.sql` and `drizzle/migrations/0001_create_business_twins.sql`.

### Table: `public.campaign_memories`

```sql
CREATE TABLE public.campaign_memories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  source_campaign_id UUID REFERENCES public.campaigns(id) ON DELETE SET NULL,
  category TEXT NOT NULL CHECK (
    category IN (
      'winning_angle',
      'channel_preference',
      'avoid_pattern',
      'audience_learning',
      'offer_note'
    )
  ),
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  confidence TEXT NOT NULL DEFAULT 'observed' CHECK (
    confidence IN ('user_confirmed', 'observed', 'inferred')
  ),
  source_type TEXT NOT NULL DEFAULT 'manual' CHECK (
    source_type IN ('manual', 'comparison', 'edit', 'reply', 'report')
  ),
  pinned BOOLEAN NOT NULL DEFAULT false,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
  last_used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX campaign_memories_user_status_idx
  ON public.campaign_memories (user_id, status, pinned DESC, updated_at DESC);

CREATE INDEX campaign_memories_source_campaign_idx
  ON public.campaign_memories (source_campaign_id)
  WHERE source_campaign_id IS NOT NULL;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.campaign_memories TO authenticated;
GRANT ALL ON public.campaign_memories TO service_role;

ALTER TABLE public.campaign_memories ENABLE ROW LEVEL SECURITY;
```

### Row-Level Security (RLS) Policies

In addition to matching `user_id = (select auth.uid())`, any row referencing `source_campaign_id` must verify that the authenticated user also owns that parent campaign (preventing cross-user campaign association):

```sql
CREATE POLICY "Owners can select their own campaign memories"
ON public.campaign_memories
FOR SELECT
TO authenticated
USING ((select auth.uid()) = user_id);

CREATE POLICY "Owners can insert their own campaign memories"
ON public.campaign_memories
FOR INSERT
TO authenticated
WITH CHECK (
  (select auth.uid()) = user_id
  AND (
    source_campaign_id IS NULL
    OR EXISTS (
      SELECT 1
      FROM public.campaigns c
      WHERE c.id = source_campaign_id
        AND c.user_id = (select auth.uid())
    )
  )
);

CREATE POLICY "Owners can update their own campaign memories"
ON public.campaign_memories
FOR UPDATE
TO authenticated
USING ((select auth.uid()) = user_id)
WITH CHECK (
  (select auth.uid()) = user_id
  AND (
    source_campaign_id IS NULL
    OR EXISTS (
      SELECT 1
      FROM public.campaigns c
      WHERE c.id = source_campaign_id
        AND c.user_id = (select auth.uid())
    )
  )
);

CREATE POLICY "Owners can delete their own campaign memories"
ON public.campaign_memories
FOR DELETE
TO authenticated
USING ((select auth.uid()) = user_id);

CREATE TRIGGER set_campaign_memories_updated_at
BEFORE UPDATE ON public.campaign_memories
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();
```

### Drizzle & Supabase Type Integration
- Update `src/integrations/supabase/types.ts` (or regenerate via Supabase CLI) to include `campaign_memories` Row/Insert/Update types.
- Keep `drizzle/schema.ts` untouched if it remains auto-generated/blank; add the SQL migration under `drizzle/migrations/` (and `supabase/migrations/` if synced).

---

## 3. How Users View, Manage, and Delete Memory

Users need full visibility and control over what SnapBrief remembers—no hidden "black box" memory.

### Viewing & Filtering
- **Location:** A dedicated **Campaign Memory** route (`/_authenticated/memory`) linked from `AppShell` (or as a tab/section linked from `Business Twin` and `Settings`), plus a compact "Memory used in this campaign" read-only summary in the campaign brief/review step.
- **List & Filters:**
  - Filter by `category` (`All`, `Winning angles`, `Channel preferences`, `Avoid`, `Audience learnings`, `Offer notes`) and `status` (`Active`, `Archived`).
  - Each card displays: `title`, `content`, `category` badge, `confidence` badge (`Confirmed`, `Observed`, `Inferred`), optional link to the `source_campaign_id` ("From: Spring Launch"), and `pinned` indicator.
  - Clear loading skeletons, empty state ("No campaign memories yet — SnapBrief will learn from your comparisons, edits, and reports, or you can add a note manually."), and error state with a retry button.

### Creating, Editing, and Pinning
- Users can **Add memory** manually (`confidence = 'user_confirmed'`, `source_type = 'manual'`).
- Users can **Edit** any memory's `title`, `content`, or `category` (editing promotes `confidence` to `'user_confirmed'`), **Pin/Unpin** high-priority rules so they are always included in prompts, or **Archive/Restore** without deleting.
- When SnapBrief proposes new memories (e.g., after saving a comparison winner or completing a campaign report), surface them as reviewable suggestions or `observed` entries that the user can confirm, edit, or dismiss.

### Deleting & Clearing
- **Single delete:** Trash action on each memory card with confirmation, calling `deleteCampaignMemory` (verifying `id` + `user_id`).
- **Bulk clear:** "Clear all memories" (or "Clear archived") action with explicit confirmation dialog, calling `clearCampaignMemories` scoped to `context.userId`.
- **Campaign deletion behaviour:** `source_campaign_id` uses `ON DELETE SET NULL` so deleting an old campaign does not silently wipe curated workspace memories; the memory remains with `source_campaign_id = NULL`.

---

## 4. Implementation Steps (with Files per Step)

### Step 1: Schema, Validation & Prompt Formatting (Pure Logic + Migration)
- **Create** `drizzle/migrations/0002_create_campaign_memories.sql` — table, indexes, grants, RLS policies, and `updated_at` trigger.
- **Update** `src/integrations/supabase/types.ts` — add `campaign_memories` table types.
- **Create** `src/lib/memory/memory-schema.ts` — Zod schemas for `CampaignMemory`, `MemoryCategory`, `MemoryConfidence`, `MemoryStatus`, input sanitizers, and `formatCampaignMemoryForPrompt(memories, limit)`.
- **Create** `src/lib/memory/memory.test.ts` — unit tests for schema validation, category/status filtering, prompt formatting, and size/count caps.

### Step 2: Authenticated Server Functions & Ownership Guards
- **Create** `src/lib/memory/memory.functions.ts` — TanStack Start `createServerFn` handlers with `requireSupabaseAuth`:
  - `listCampaignMemories` (optional category/status filter)
  - `upsertCampaignMemory` (create/update; verifies `source_campaign_id` ownership when provided)
  - `toggleCampaignMemoryPin` / `setCampaignMemoryStatus`
  - `deleteCampaignMemory`
  - `clearCampaignMemories`
- **Update** `src/lib/memory/memory.test.ts` — tests for ownership validation and server input rules.

### Step 3: AI Pipeline Integration (Read-Only Context Injection)
- **Update** `src/lib/ai/director.server.ts` — add optional `campaignMemoryContext?: string` to `DirectorContext`.
- **Update** `src/lib/ai/context.server.ts` — add `loadCampaignMemoryContext(supabase, userId)` and include it in `campaignContext(...)` and `toContext(...)`.
- **Update** `src/lib/ai/prompts.server.ts` — append `campaignMemoryContext` in the prompt builder with clear instructions that it represents learned preferences and must not override explicit brief fields or verified Business Twin facts.
- **Update** `src/lib/ai/context.test.ts` — verify memory context is included cleanly and omitted when empty.

### Step 4: Memory Management UI
- **Create** `src/routes/_authenticated/memory.tsx` — Campaign Memory page with category/status filters, add/edit modal or inline form, pin/archive/delete/clear-all actions, 390px-safe responsive layout, and loading/empty/error+retry states.
- **Update** `src/components/app/AppShell.tsx` — add navigation link to `/memory` (desktop nav + mobile dropdown).
- **Update** `src/routes/_authenticated/campaigns.new.tsx` (optional enhancement) — show a compact count/preview link of active Campaign Memories that will inform generation.

### Step 5: Automatic Memory Capture Hooks (Follow-up)
- **Create** `src/lib/memory/capture.server.ts` — helper to record non-duplicate `observed` memories from comparison winners (`src/lib/comparison.ts` / `src/lib/lab.functions.ts`), reply insights (`src/lib/replies/replies.server.ts`), and campaign reports (`src/lib/report/report.ts`).
- **Update** `src/lib/memory/memory.test.ts` — tests for deduplication and safe truncation during automatic capture.
