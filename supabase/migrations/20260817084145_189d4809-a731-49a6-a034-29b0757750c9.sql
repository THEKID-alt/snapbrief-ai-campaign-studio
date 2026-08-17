
create or replace function public.update_updated_at_column()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

alter table public.campaigns
  add column if not exists mode text not null default 'guided',
  add column if not exists intelligence jsonb,
  add column if not exists persona jsonb,
  add column if not exists brief jsonb,
  add column if not exists creative_bible jsonb,
  add column if not exists competitors jsonb,
  add column if not exists asset_plan jsonb,
  add column if not exists review jsonb,
  add column if not exists product_url text,
  add column if not exists extra_notes text;

alter table public.profiles
  add column if not exists brand_kit jsonb not null default '{}'::jsonb;

create table if not exists public.campaign_assets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  kind text not null check (kind in ('image','video','audio')),
  purpose text not null default 'general',
  name text not null,
  status text not null default 'pending' check (status in ('pending','generating','ready','failed')),
  provider text,
  model text,
  prompt text,
  storage_path text,
  mime_type text,
  size_bytes bigint,
  duration_seconds numeric,
  aspect_ratio text,
  external_job_id text,
  version integer not null default 1,
  parent_asset_id uuid references public.campaign_assets(id) on delete set null,
  is_selected boolean not null default false,
  error text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists campaign_assets_campaign_idx on public.campaign_assets(campaign_id, created_at desc);

grant select, insert, update, delete on public.campaign_assets to authenticated;
grant all on public.campaign_assets to service_role;
alter table public.campaign_assets enable row level security;

drop policy if exists "Users manage their own campaign assets" on public.campaign_assets;
create policy "Users manage their own campaign assets" on public.campaign_assets
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

create table if not exists public.campaign_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  role text not null check (role in ('user','assistant')),
  content text not null,
  actions jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists campaign_messages_campaign_idx on public.campaign_messages(campaign_id, created_at);

grant select, insert, delete on public.campaign_messages to authenticated;
grant all on public.campaign_messages to service_role;
alter table public.campaign_messages enable row level security;

drop policy if exists "Users manage their own campaign messages" on public.campaign_messages;
create policy "Users manage their own campaign messages" on public.campaign_messages
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

create table if not exists public.provider_usage_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  campaign_id uuid references public.campaigns(id) on delete set null,
  provider text not null,
  model text,
  kind text not null,
  status text not null,
  error text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists provider_usage_user_idx on public.provider_usage_events(user_id, created_at desc);

grant select, insert on public.provider_usage_events to authenticated;
grant all on public.provider_usage_events to service_role;
alter table public.provider_usage_events enable row level security;

drop policy if exists "Users read their own usage events" on public.provider_usage_events;
create policy "Users read their own usage events" on public.provider_usage_events
  for select to authenticated using (auth.uid() = user_id);

drop policy if exists "Users insert their own usage events" on public.provider_usage_events;
create policy "Users insert their own usage events" on public.provider_usage_events
  for insert to authenticated with check (auth.uid() = user_id);

drop trigger if exists campaign_assets_updated_at on public.campaign_assets;
create trigger campaign_assets_updated_at before update on public.campaign_assets
  for each row execute function public.update_updated_at_column();

drop policy if exists "Users read own generated assets" on storage.objects;
create policy "Users read own generated assets" on storage.objects
  for select to authenticated
  using (bucket_id = 'campaign-assets' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "Users write own generated assets" on storage.objects;
create policy "Users write own generated assets" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'campaign-assets' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "Users delete own generated assets" on storage.objects;
create policy "Users delete own generated assets" on storage.objects
  for delete to authenticated
  using (bucket_id = 'campaign-assets' and (storage.foldername(name))[1] = auth.uid()::text);
