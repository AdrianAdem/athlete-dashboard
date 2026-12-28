-- Enforce the Art. 9 consent in the database, not only in the UI: without a
-- user_consents row a signed-in user can read, export and delete their health
-- data, but not add or change it. Restrictive policies are ANDed with own_rows.
-- The service role bypasses RLS; strava-sync and garmin-sync check themselves.
CREATE OR REPLACE FUNCTION public.has_health_consent()
RETURNS boolean
LANGUAGE sql STABLE SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_consents
    WHERE user_id = (SELECT auth.uid()) AND kind = 'health_data'
  );
$$;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'daily_todos',
    'sport_todos',
    'training_plans',
    'training_exercises',
    'training_logs',
    'nutrition_log',
    'water_log',
    'weight_log',
    'weekly_reports',
    'routines',
    'routine_items',
    'routine_logs',
    'custom_foods',
    'micronutrient_log',
    'garmin_health_data',
    'cardio_activities',
    'cardio_goals',
    'user_profiles'
  ] LOOP
    EXECUTE format('DROP POLICY IF EXISTS consent_insert ON public.%I', t);
    EXECUTE format('CREATE POLICY consent_insert ON public.%I AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK ((SELECT public.has_health_consent()))', t);
    EXECUTE format('DROP POLICY IF EXISTS consent_update ON public.%I', t);
    EXECUTE format('CREATE POLICY consent_update ON public.%I AS RESTRICTIVE FOR UPDATE TO authenticated USING (true) WITH CHECK ((SELECT public.has_health_consent()))', t);
  END LOOP;
END $$;
