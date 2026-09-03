ALTER TABLE public.campaigns
  ADD COLUMN IF NOT EXISTS production_plan jsonb,
  ADD COLUMN IF NOT EXISTS variations jsonb,
  ADD COLUMN IF NOT EXISTS selected_variation_id text,
  ADD COLUMN IF NOT EXISTS hooks jsonb;