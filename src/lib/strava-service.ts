import type { CardioActivity } from "@/types/database";
// Strava API service — all calls go through Edge Functions
import { supabase, functionHeaders } from "./supabase";
import { uid } from "./auth";
import { IS_DEMO } from "./demo-client";
import { isNative } from "./platform";

const FUNCTIONS_URL = import.meta.env.VITE_SUPABASE_URL + "/functions/v1";

// Edge functions answer errors with JSON too; without this check an error body
// would be returned as if it were data (e.g. `connected: undefined`).
async function stravaFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${FUNCTIONS_URL}/${path}`, {
    ...init,
    headers: { ...(await functionHeaders()), ...init?.headers },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? `Strava request failed (${res.status})`);
  return body as T;
}

function postJson(body: Record<string, unknown>): RequestInit {
  return {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  };
}

export interface StravaStatus {
  connected: boolean;
  athlete_name: string | null;
  athlete_id: number | null;
  last_updated: string | null;
}

/** Completes a Strava link started in this account (see strava-auth callback). */
export async function finalizeStravaConnection(state: string, claim: string): Promise<void> {
  if (IS_DEMO) return;
  await stravaFetch("strava-auth/finalize", postJson({ state, claim }));
}

export async function getStravaStatus(): Promise<StravaStatus> {
  // Demo mode has no edge functions; the fixture activities are already loaded,
  // so report a connected account rather than an error state.
  if (IS_DEMO) {
    return {
      connected: true,
      athlete_name: "Demo Athlete",
      athlete_id: 0,
      last_updated: new Date().toISOString(),
    };
  }
  return stravaFetch<StravaStatus>(`strava-auth/status`);
}

export async function getStravaAuthUrl(): Promise<string> {
  if (IS_DEMO) throw new Error("Im Demo-Modus nicht verfügbar");
  const data = await stravaFetch<{ url: string }>(
    // The function returns to the app's URL scheme instead of the web page.
    `strava-auth/authorize${isNative ? "?client=native" : ""}`,
  );
  return data.url;
}

export async function disconnectStrava(): Promise<void> {
  if (IS_DEMO) throw new Error("Im Demo-Modus nicht verfügbar");
  await stravaFetch("strava-auth/disconnect", postJson({}));
}

export async function syncStravaActivities(): Promise<{ imported: number; skipped: number }> {
  if (IS_DEMO) return { imported: 0, skipped: 0 };
  // The edge function pages through Strava itself and only fetches activities
  // newer than the newest stored one.
  return stravaFetch("strava-sync/activities", postJson({}));
}

// The list only needs the route line from raw_data; the full Strava payload
// per row made the Ausdauer page download megabytes. The detail page loads
// the whole row itself.
const LIST_COLUMNS =
  "id, user_id, source, external_id, activity_type, name, start_date, elapsed_time_sec, moving_time_sec, distance_m, elevation_gain_m, avg_heartrate, max_heartrate, avg_speed_ms, avg_pace_sec_per_km, calories, created_at, map:raw_data->map";

export async function getCardioActivities(limit = 50) {
  const { data, error } = await supabase
    .from("cardio_activities")
    .select(LIST_COLUMNS)
    .eq("user_id", uid())
    .order("start_date", { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);
  // Rebuild the raw_data shape the list code reads (raw_data.map.summary_polyline).
  // The demo client returns whole rows, which already have raw_data.
  return ((data ?? []) as unknown as (CardioActivity & { map?: unknown })[]).map(
    ({ map, ...row }) => ({ ...row, raw_data: row.raw_data ?? (map ? { map } : null) }),
  ) as CardioActivity[];
}

/** Calories burned in all synced activities (runs, rides, strength sessions
 *  recorded on the watch) that started on the given local day (YYYY-MM-DD).
 *  They are added to that day's calorie goal. */
export async function getBurnedCalories(date: string): Promise<number> {
  const start = new Date(`${date}T00:00:00`);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  const { data, error } = await supabase
    .from("cardio_activities")
    .select("calories")
    .eq("user_id", uid())
    .gte("start_date", start.toISOString())
    // lte on the last millisecond instead of lt on midnight: the demo client
    // has no lt, and Strava start times are whole seconds anyway.
    .lte("start_date", new Date(end.getTime() - 1).toISOString());
  if (error) throw new Error(error.message);
  return ((data ?? []) as { calories: number | null }[]).reduce(
    (sum, a) => sum + (a.calories ?? 0),
    0,
  );
}

export async function getActivityDetail(activityId: string) {
  if (IS_DEMO) return {};
  return stravaFetch<Record<string, unknown>>(
    "strava-sync/activity",
    postJson({ activity_id: activityId }),
  );
}

export async function getActivityStreams(activityId: string, keys?: string) {
  if (IS_DEMO) return {};
  return stravaFetch<Record<string, unknown[]>>(
    "strava-sync/streams",
    postJson({ activity_id: activityId, keys }),
  );
}

export async function saveManualActivity(activity: {
  activity_type: string;
  name: string;
  start_date: string;
  elapsed_time_sec: number;
  moving_time_sec: number;
  distance_m: number;
  elevation_gain_m: number;
  avg_pace_sec_per_km: number | null;
  avg_speed_ms: number | null;
  calories: number | null;
  raw_data: Record<string, unknown>;
}) {
  const { data, error } = await supabase
    .from("cardio_activities")
    .insert({
      user_id: uid(),
      source: "manual",
      external_id: null,
      ...activity,
      avg_heartrate: null,
      max_heartrate: null,
    })
    .select()
    .single();
  if (error) throw error;
  return data;
}
