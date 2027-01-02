-- Personal calendar subscription link (edge function calendar-feed). One row per
-- user; deleting it revokes the link. Replacing a link is delete + insert.
CREATE TABLE IF NOT EXISTS public.calendar_feeds (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  token text NOT NULL UNIQUE CHECK (token ~ '^[0-9a-f]{64}$'),
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.calendar_feeds ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.calendar_feeds FROM anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.calendar_feeds TO authenticated;

DROP POLICY IF EXISTS own_select ON public.calendar_feeds;
CREATE POLICY own_select ON public.calendar_feeds FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS own_delete ON public.calendar_feeds;
CREATE POLICY own_delete ON public.calendar_feeds FOR DELETE TO authenticated
  USING (user_id = (SELECT auth.uid()));
-- The feed shares training data, so creating it needs the health data consent.
DROP POLICY IF EXISTS own_insert ON public.calendar_feeds;
CREATE POLICY own_insert ON public.calendar_feeds FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND EXISTS (SELECT 1 FROM public.user_consents c
                WHERE c.user_id = (SELECT auth.uid()) AND c.kind = 'health_data')
  );
