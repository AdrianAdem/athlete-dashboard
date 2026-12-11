import { useCallback, useEffect, useState } from "react";
import { getBurnedCalories } from "@/lib/strava-service";
import { supabase } from "@/lib/supabase";
import { uid } from "@/lib/auth";
import { daysFromToday, isRoutineActiveToday, todayString } from "@/lib/utils";
import { getGarminData, type GarminHealthEntry } from "@/lib/garmin-service";
import { useDayChange } from "@/lib/use-day-change";
import type {
  DailyTodo,
  NutritionLog,
  Routine,
  SportTodo,
  WaterLog,
  WeightLog,
} from "@/types/database";

// The Todos page writes new todos to sport_todos and also lists daily_todos;
// Home has to read both or it stays empty.
export type HomeTodo = (DailyTodo | SportTodo) & { table: "daily_todos" | "sport_todos" };

export type DataSource =
  "profile" | "nutrition" | "water" | "weight" | "training" | "routines" | "todos" | "garmin";

export interface DashboardData {
  name: string;
  nutrition: {
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    /** Base goal from the profile plus today's burned activity calories. */
    goal: number;
    burned: number;
  };
  water: { ml: number; goalMl: number };
  /** Latest weigh-ins, newest first, at most seven. */
  weights: WeightLog[];
  trainingCount: number;
  routines: { total: number; done: number; items: { name: string; done: boolean }[] };
  todos: HomeTodo[];
  /** Garmin days of the last two weeks, any order; widgets pick what they need. */
  garmin: GarminHealthEntry[];
}

const EMPTY: DashboardData = {
  name: "",
  nutrition: { calories: 0, protein: 0, carbs: 0, fat: 0, goal: 2500, burned: 0 },
  water: { ml: 0, goalMl: 3000 },
  weights: [],
  trainingCount: 0,
  routines: { total: 0, done: 0, items: [] },
  todos: [],
  garmin: [],
};

/**
 * Everything the home widgets show, loaded in one pass. A failing source marks
 * only its own widget as failed; the others still render.
 */
export function useDashboardData() {
  const [data, setData] = useState<DashboardData>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState<Set<DataSource>>(new Set());
  const [todoError, setTodoError] = useState(false);

  const load = useCallback(async () => {
    const today = todayString();
    const errors = new Set<DataSource>();

    let garminFailed = false;
    // Started alongside the other queries, not after them: it needs nothing
    // from them, and waiting cost a full extra round trip.
    const routinesPromise = loadRoutines(today);
    // Handled where it is awaited; avoid an unhandled-rejection warning meanwhile.
    routinesPromise.catch(() => {});
    const [
      todosRes,
      sportTodosRes,
      nutritionRes,
      waterRes,
      weightRes,
      trainingRes,
      profileRes,
      burned,
      garmin,
    ] = await Promise.all([
      supabase
        .from("daily_todos")
        .select("*")
        .eq("user_id", uid())
        .eq("due_date", today)
        .order("created_at", { ascending: false }),
      supabase
        .from("sport_todos")
        .select("*")
        .eq("user_id", uid())
        .eq("due_date", today)
        .order("created_at", { ascending: false }),
      supabase
        .from("nutrition_log")
        .select("calories, protein_g, carbs_g, fat_g")
        .eq("user_id", uid())
        .eq("date", today),
      supabase.from("water_log").select("amount_ml").eq("user_id", uid()).eq("date", today),
      supabase
        .from("weight_log")
        .select("*")
        .eq("user_id", uid())
        .order("date", { ascending: false })
        .limit(7),
      supabase.from("training_logs").select("id").eq("user_id", uid()).eq("date", today),
      supabase
        .from("user_profiles")
        .select("name, calorie_goal, water_goal_ml")
        .eq("id", uid())
        .maybeSingle(),
      // Without activity calories the card still works on the base goal,
      // so a failure here is only logged and does not mark the card broken.
      getBurnedCalories(today).catch((err: unknown) => {
        console.error(err);
        return 0;
      }),
      getGarminData(daysFromToday(-13), today).catch((err: unknown) => {
        console.error(err);
        garminFailed = true;
        return [] as GarminHealthEntry[];
      }),
    ]);

    if (todosRes.error || sportTodosRes.error) errors.add("todos");
    if (nutritionRes.error) errors.add("nutrition");
    if (waterRes.error) errors.add("water");
    if (weightRes.error) errors.add("weight");
    if (trainingRes.error) errors.add("training");
    if (profileRes.error) errors.add("profile");
    if (garminFailed) errors.add("garmin");

    const totals = ((nutritionRes.data ?? []) as NutritionLog[]).reduce(
      (acc, n) => ({
        calories: acc.calories + (n.calories ?? 0),
        protein: acc.protein + (n.protein_g ?? 0),
        carbs: acc.carbs + (n.carbs_g ?? 0),
        fat: acc.fat + (n.fat_g ?? 0),
      }),
      { calories: 0, protein: 0, carbs: 0, fat: 0 },
    );
    const profile = profileRes.data as {
      name: string | null;
      calorie_goal: number | null;
      water_goal_ml: number | null;
    } | null;

    let routines = EMPTY.routines;
    try {
      routines = await routinesPromise;
    } catch (err) {
      console.error(err);
      errors.add("routines");
    }

    setData({
      name: profile?.name?.trim() ?? "",
      nutrition: {
        ...totals,
        goal: (profile?.calorie_goal || EMPTY.nutrition.goal) + burned,
        burned,
      },
      water: {
        ml: ((waterRes.data ?? []) as WaterLog[]).reduce((s, w) => s + w.amount_ml, 0),
        goalMl: profile?.water_goal_ml || EMPTY.water.goalMl,
      },
      weights: (weightRes.data ?? []) as WeightLog[],
      trainingCount: trainingRes.data?.length ?? 0,
      routines,
      garmin,
      todos: [
        ...((sportTodosRes.data ?? []) as SportTodo[]).map((t) => ({
          ...t,
          table: "sport_todos" as const,
        })),
        ...((todosRes.data ?? []) as DailyTodo[]).map((t) => ({
          ...t,
          table: "daily_todos" as const,
        })),
      ],
    });
    setFailed(errors);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);
  // The installed app is resumed, not reloaded: after a night in the
  // background it still showed yesterday's numbers.
  useDayChange(() => void load());

  const toggleTodo = async (todo: HomeTodo) => {
    setTodoError(false);
    const flip = (completed: boolean) =>
      setData((d) => ({
        ...d,
        todos: d.todos.map((t) =>
          t.id === todo.id && t.table === todo.table ? { ...t, completed } : t,
        ),
      }));
    flip(!todo.completed);
    const { error } = await supabase
      .from(todo.table)
      .update({ completed: !todo.completed })
      .eq("id", todo.id);
    if (error) {
      flip(todo.completed);
      setTodoError(true);
    }
  };

  return { data, loading, failed, reload: load, toggleTodo, todoError };
}

async function loadRoutines(today: string): Promise<DashboardData["routines"]> {
  const { data: routinesData, error } = await supabase
    .from("routines")
    .select("id, name, area, weekdays, start_date, end_date")
    .eq("user_id", uid())
    .eq("is_active", true);
  if (error) throw new Error(error.message);
  const jsDay = new Date().getDay();
  const weekday = jsDay === 0 ? 6 : jsDay - 1;
  const todayRoutines = ((routinesData ?? []) as Routine[]).filter(
    (r) =>
      (!r.weekdays || r.weekdays.length === 0 || r.weekdays.includes(weekday)) &&
      isRoutineActiveToday(r.start_date, r.end_date),
  );
  const routineIds = todayRoutines.map((r) => r.id);
  if (routineIds.length === 0) return { total: 0, done: 0, items: [] };
  // "Done" is derived the same way as on the Aufgaben page: every step that
  // still exists is ticked in today's log. The stored `completed` flag goes
  // stale when steps are added or deleted afterwards.
  const [logsRes, itemsRes] = await Promise.all([
    supabase
      .from("routine_logs")
      .select("routine_id, completed_items")
      .in("routine_id", routineIds)
      .eq("user_id", uid())
      .eq("date", today),
    supabase.from("routine_items").select("id, routine_id").in("routine_id", routineIds),
  ]);
  if (logsRes.error) throw new Error(logsRes.error.message);
  if (itemsRes.error) throw new Error(itemsRes.error.message);
  const ticked = new Map(
    (logsRes.data ?? []).map((l) => [
      l.routine_id as string,
      new Set(l.completed_items as string[]),
    ]),
  );
  const stepsByRoutine = new Map<string, string[]>();
  for (const item of itemsRes.data ?? []) {
    const list = stepsByRoutine.get(item.routine_id as string) ?? [];
    list.push(item.id as string);
    stepsByRoutine.set(item.routine_id as string, list);
  }
  const items = todayRoutines.map((r) => {
    const steps = stepsByRoutine.get(r.id) ?? [];
    const done = ticked.get(r.id);
    return { name: r.name, done: steps.length > 0 && !!done && steps.every((id) => done.has(id)) };
  });
  return { total: items.length, done: items.filter((i) => i.done).length, items };
}
