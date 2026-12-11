-- Home screen layout per user: which widgets, in which order and size.
-- One row per user; widgets is [{ "id": "kalorien", "size": "l" }, ...] in
-- display order, widgets not listed are hidden. The app validates the list on
-- read (src/lib/dashboard-layout.ts normalizeLayout), so a widget removed in a
-- later version simply drops out.
--
-- Own policy here on purpose: never re-run 016, its first step drops every
-- policy in public, including this one and 017's.
CREATE TABLE IF NOT EXISTS public.dashboard_layouts (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  widgets jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(widgets) = 'array'),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.dashboard_layouts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS own_rows ON public.dashboard_layouts;
CREATE POLICY own_rows ON public.dashboard_layouts FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()));

REVOKE ALL ON public.dashboard_layouts FROM anon;

-- updated_at comes from the database, not from the client.
CREATE OR REPLACE FUNCTION public.stamp_layout_time()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS stamp_layout_time ON public.dashboard_layouts;
CREATE TRIGGER stamp_layout_time
  BEFORE INSERT OR UPDATE ON public.dashboard_layouts
  FOR EACH ROW EXECUTE FUNCTION public.stamp_layout_time();
