// Training calendar subscription (ICS) for Apple and Google Calendar.
// Calendar apps cannot send headers, so the random token in the URL is the
// credential. Only plan, routine and task names leave the database.

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { addDays, buildCalendar } from "./ics.ts";

const text = (body: string, status: number) =>
  new Response(body, { status, headers: { "Content-Type": "text/plain; charset=utf-8" } });

serve(async (req) => {
  if (req.method !== "GET" && req.method !== "HEAD") return text("Method not allowed", 405);
  const token = new URL(req.url).searchParams.get("token") ?? "";
  if (!/^[0-9a-f]{64}$/.test(token)) return text("Not found", 404);

  const db = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  try {
    const feed = await db.from("calendar_feeds").select("user_id").eq("token", token).maybeSingle();
    if (feed.error) throw feed.error;
    if (!feed.data) return text("Not found", 404);
    // The service role bypasses RLS: every query below filters by this user.
    const userId = feed.data.user_id as string;

    const consent = await db
      .from("user_consents")
      .select("version")
      .eq("user_id", userId)
      .eq("kind", "health_data")
      .maybeSingle();
    if (consent.error) throw consent.error;
    if (!consent.data) return text("Not found", 404);

    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(
      new Date(),
    );
    const [plans, routines, todos] = await Promise.all([
      db.from("training_plans").select("id, name").eq("user_id", userId).eq("is_active", true),
      db
        .from("routines")
        .select("name, weekdays, start_date, end_date")
        .eq("user_id", userId)
        .eq("area", "sport")
        .eq("is_active", true),
      db
        .from("sport_todos")
        .select("title, due_date")
        .eq("user_id", userId)
        .gte("due_date", addDays(today, -30))
        .lte("due_date", addDays(today, 180)),
    ]);
    if (plans.error) throw plans.error;
    if (routines.error) throw routines.error;
    if (todos.error) throw todos.error;

    const exercises = await db
      .from("training_exercises")
      .select("plan_id, day_label")
      .in(
        "plan_id",
        plans.data.map((p) => p.id),
      )
      .eq("is_active", true);
    if (exercises.error) throw exercises.error;

    const calendar = buildCalendar(
      {
        plans: plans.data,
        exercises: exercises.data,
        routines: routines.data,
        todos: todos.data,
      },
      today,
    );
    return new Response(calendar, {
      headers: {
        "Content-Type": "text/calendar; charset=utf-8",
        "Content-Disposition": 'inline; filename="training.ics"',
        "Cache-Control": "private, max-age=900",
      },
    });
  } catch (err) {
    console.error("calendar-feed failed:", (err as Error).message);
    // An error status keeps the subscriber's last good copy; an empty calendar would wipe it.
    return text("Temporarily unavailable", 503);
  }
});
