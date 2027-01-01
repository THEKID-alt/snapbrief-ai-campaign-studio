CREATE TABLE public.campaign_memories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  brand_name TEXT NOT NULL CHECK (char_length(brand_name) <= 120),
  content TEXT NOT NULL CHECK (char_length(content) <= 500),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX campaign_memories_user_status_idx
  ON public.campaign_memories (user_id, status, updated_at DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.campaign_memories TO authenticated;
GRANT ALL ON public.campaign_memories TO service_role;

ALTER TABLE public.campaign_memories ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owners can select their own campaign memories"
ON public.campaign_memories
FOR SELECT
TO authenticated
USING ((select auth.uid()) = user_id);

CREATE POLICY "Owners can insert their own campaign memories"
ON public.campaign_memories
FOR INSERT
TO authenticated
WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "Owners can update their own campaign memories"
ON public.campaign_memories
FOR UPDATE
TO authenticated
USING ((select auth.uid()) = user_id)
WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "Owners can delete their own campaign memories"
ON public.campaign_memories
FOR DELETE
TO authenticated
USING ((select auth.uid()) = user_id);

CREATE TRIGGER set_campaign_memories_updated_at
BEFORE UPDATE ON public.campaign_memories
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();