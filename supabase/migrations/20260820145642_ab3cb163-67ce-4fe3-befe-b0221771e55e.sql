ALTER TABLE public.campaigns
  ADD COLUMN IF NOT EXISTS clarifications jsonb,
  ADD COLUMN IF NOT EXISTS answers jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS angles jsonb,
  ADD COLUMN IF NOT EXISTS selected_angle text,
  ADD COLUMN IF NOT EXISTS brief_approved_at timestamptz;