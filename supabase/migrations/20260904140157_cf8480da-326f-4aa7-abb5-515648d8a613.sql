ALTER TABLE public.campaigns
  ADD COLUMN IF NOT EXISTS saved_hooks jsonb,
  ADD COLUMN IF NOT EXISTS platform_adaptations jsonb,
  ADD COLUMN IF NOT EXISTS consistency_check jsonb,
  ADD COLUMN IF NOT EXISTS comparisons jsonb,
  ADD COLUMN IF NOT EXISTS review_history jsonb,
  ADD COLUMN IF NOT EXISTS persona_ai jsonb,
  ADD COLUMN IF NOT EXISTS persona_edited_at timestamp with time zone;

CREATE TABLE IF NOT EXISTS public.campaign_section_versions (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  campaign_id uuid NOT NULL REFERENCES public.campaigns(id) ON DELETE CASCADE,
  section_type text NOT NULL,
  content jsonb NOT NULL DEFAULT '{}'::jsonb,
  source text NOT NULL DEFAULT 'snapshot',
  note text,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.campaign_section_versions TO authenticated;
GRANT ALL ON public.campaign_section_versions TO service_role;

ALTER TABLE public.campaign_section_versions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "section_versions_all_own" ON public.campaign_section_versions
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS campaign_section_versions_campaign_idx
  ON public.campaign_section_versions (campaign_id, section_type, created_at DESC);