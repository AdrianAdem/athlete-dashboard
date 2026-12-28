import { supabase } from "./supabase";
import { uid } from "./auth";
import { saveExportFile } from "./export-file";
import { todayString } from "./utils";

// Full backup of everything the user owns. The earlier list missed routines,
// cardio, custom foods, the profile and Garmin data, so the "backup" silently
// lacked them.
export async function exportUserData(): Promise<void> {
  const byUser = [
    "user_profiles",
    "daily_todos",
    "sport_todos",
    "training_plans",
    "training_exercises",
    "training_logs",
    "nutrition_log",
    "water_log",
    "weight_log",
    "weekly_reports",
    "routines",
    "routine_logs",
    "cardio_activities",
    "cardio_goals",
    "custom_foods",
    "garmin_health_data",
    "dashboard_layouts",
    // Legacy table the app no longer writes, still holding data.
    "micronutrient_log",
  ];
  const allData: Record<string, unknown[]> = {};
  for (const table of byUser) {
    // user_profiles is keyed by id; training_exercises hangs off plans.
    const query =
      table === "user_profiles"
        ? supabase.from(table).select("*").eq("id", uid())
        : table === "training_exercises"
          ? supabase
              .from(table)
              .select("*")
              .in(
                "plan_id",
                ((allData.training_plans ?? []) as { id: string }[]).map((p) => p.id),
              )
          : supabase.from(table).select("*").eq("user_id", uid());
    const { data, error } = await query;
    if (error) throw new Error(`${table}: ${error.message}`);
    allData[table] = data ?? [];
  }
  // routine_items has no user_id; it belongs to the exported routines.
  const routineIds = (allData.routines as { id: string }[]).map((r) => r.id);
  const { data: items, error: itemsError } = await supabase
    .from("routine_items")
    .select("*")
    .in("routine_id", routineIds);
  if (itemsError) throw new Error(`routine_items: ${itemsError.message}`);
  allData.routine_items = items ?? [];

  const fileName = `athlete-dashboard-export-${todayString()}.json`;
  await saveExportFile(fileName, JSON.stringify(allData, null, 2));
}
