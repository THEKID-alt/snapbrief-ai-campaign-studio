<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Keep campaign sub-navigation backed by real leaf routes, and comparisons persisted through authenticated server functions; links must never target unfinished placeholders.
- Campaign child writes must verify both the authenticated owner and the parent campaign, with matching restrictive database policies; checking only a child user_id allows cross-campaign associations.
- Preserve section drafts across query refetches and clear only explicitly saved or discarded drafts; refetch timestamps are not edit ownership.
- Share strict comparison write validation and pure history-update logic between UI and server; keep legacy reads tolerant of missing C fields to preserve historical A/B records.
- Keep campaign channel metadata and future outbound delivery adapters (including planned WhatsApp Business) behind `src/lib/channels/registry.ts` so distribution channels plug in without refactoring campaign storage or generation.
