CREATE TABLE public.business_twins (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
  business_profile JSONB NOT NULL DEFAULT '{}'::jsonb,
  audience_profile JSONB NOT NULL DEFAULT '{}'::jsonb,
  positioning JSONB NOT NULL DEFAULT '{}'::jsonb,
  competitors JSONB NOT NULL DEFAULT '[]'::jsonb,
  market_insights JSONB NOT NULL DEFAULT '[]'::jsonb,
  evidence_sources JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.business_twins TO authenticated;
GRANT ALL ON public.business_twins TO service_role;

ALTER TABLE public.business_twins ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owners can select their own business twin"
ON public.business_twins
FOR SELECT
TO authenticated
USING ((select auth.uid()) = user_id);

CREATE POLICY "Owners can insert their own business twin"
ON public.business_twins
FOR INSERT
TO authenticated
WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "Owners can update their own business twin"
ON public.business_twins
FOR UPDATE
TO authenticated
USING ((select auth.uid()) = user_id)
WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "Owners can delete their own business twin"
ON public.business_twins
FOR DELETE
TO authenticated
USING ((select auth.uid()) = user_id);

CREATE TRIGGER set_business_twins_updated_at
BEFORE UPDATE ON public.business_twins
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();