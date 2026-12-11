import { useState, useEffect, useCallback } from "react";
import { PageHeader } from "@/components/glass/page-header";
import {
  Play,
  ChevronLeft,
  ChevronRight,
  Plus,
  Check,
  Trophy,
  Flame,
  X,
  SkipForward,
  Trash2,
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import { uid } from "@/lib/auth";
import { Input } from "@/components/ui/input";
import { useWorkout } from "@/lib/workout-context";
import type { SetLog } from "@/types/database";

export function TrainingLogPage() {
  const workout = useWorkout();
  const [loading, setLoading] = useState(true);
  const [availableDays, setAvailableDays] = useState<string[]>([]);
  const [selectedDay, setSelectedDay] = useState("");
  const [history, setHistory] = useState<
    { date: string; exercises: { id: string; name: string; sets: SetLog[] }[] }[]
  >([]);

  const totalSetsCount = workout.exercises.reduce((sum, ex) => sum + ex.sets_data.length, 0);
  const completedSetsCount = workout.exercises.reduce(
    (sum, ex) => sum + ex.sets_data.filter((s) => s.completed).length,
    0,
  );

  const fetchActivePlan = useCallback(async () => {
    const { data: plans } = await supabase
      .from("training_plans")
      .select("id")
      .eq("user_id", uid())
      .eq("is_active", true);
    if (!plans || plans.length === 0) {
      setLoading(false);
      return;
    }
    const planIds = plans.map((p) => p.id);
    const { data: exs } = await supabase
      .from("training_exercises")
      .select("*")
      .in("plan_id", planIds)
      .eq("is_active", true)
      .order("order_index");
    if (exs) {
      setAvailableDays([...new Set((exs as { day_label: string }[]).map((e) => e.day_label))]);
    }

    const { data: logs } = await supabase
      .from("training_logs")
      .select("id, date, sets_completed, training_exercises(name)")
      .eq("user_id", uid())
      .order("date", { ascending: false })
      .limit(50);
    if (logs) {
      const grouped = new Map<string, { id: string; name: string; sets: SetLog[] }[]>();
      for (const log of logs as unknown as {
        id: string;
        date: string;
        sets_completed: SetLog[];
        training_exercises: { name: string } | null;
      }[]) {
        const arr = grouped.get(log.date) ?? [];
        arr.push({
          id: log.id,
          name: log.training_exercises?.name ?? "?",
          sets: log.sets_completed,
        });
        grouped.set(log.date, arr);
      }
      setHistory(Array.from(grouped, ([date, exercises]) => ({ date, exercises })));
    }

    setLoading(false);
  }, []);

  useEffect(() => {
    fetchActivePlan();
  }, [fetchActivePlan]);

  const deleteLog = async (logId: string, name: string) => {
    if (!window.confirm(`Eintrag „${name}“ endgültig löschen?`)) return;
    const { error } = await supabase.from("training_logs").delete().eq("id", logId);
    if (error) {
      alert("Löschen fehlgeschlagen. Verbindung prüfen.");
      return;
    }
    setHistory((prev) =>
      prev
        .map((day) => ({ ...day, exercises: day.exercises.filter((ex) => ex.id !== logId) }))
        .filter((day) => day.exercises.length > 0),
    );
  };

  const handleStartWorkout = async () => {
    if (!selectedDay) return;
    await workout.startWorkout(selectedDay);
  };

  const handleCloseSummary = () => {
    workout.closeSummary();
    fetchActivePlan();
  };

  if (loading)
    return (
      <div className="flex min-h-screen items-center justify-center text-neutral-500">Laden...</div>
    );

  // ── Workout Summary ──
  if (workout.summary) {
    const summary = workout.summary;
    return (
      <div className="flex min-h-screen flex-col bg-gradient-to-b from-neutral-900 to-black p-4">
        <div className="flex justify-end">
          <button onClick={handleCloseSummary} className="rounded-full bg-neutral-800 p-2">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="flex flex-col items-center justify-center gap-6 py-8">
          <p className="text-lg text-neutral-400">Glückwunsch!</p>
          <div className="text-center">
            <p className="text-neutral-400">Du hast</p>
            <p className="text-3xl font-bold">
              {summary.totalSets} Sets <span className="text-neutral-500">mit</span>
            </p>
            <p className="text-3xl font-bold">
              {summary.totalWeightKg.toLocaleString()} kg
              <span className="text-neutral-500"> in </span>
              {summary.durationMin} min
            </p>
            <p className="text-neutral-400">absolviert</p>
          </div>
          <div className="flex gap-3">
            <div className="flex items-center gap-1.5 rounded-full bg-neutral-800 px-3 py-1.5">
              <Flame className="h-4 w-4 text-orange-500" />
              <span className="text-sm">{Math.round(summary.totalWeightKg * 0.03)} kcal</span>
            </div>
            {summary.records > 0 && (
              <div className="flex items-center gap-1.5 rounded-full bg-neutral-800 px-3 py-1.5">
                <Trophy className="h-4 w-4 text-yellow-500" />
                <span className="text-sm">
                  {summary.records} Rekord{summary.records > 1 ? "e" : ""}
                </span>
              </div>
            )}
          </div>
        </div>
        <div className="space-y-2 px-2 pb-4">
          {summary.exercises.map((ex, i) => (
            <div key={i} className="flex items-center justify-between surface p-4">
              <div>
                <p className="text-sm font-medium">{ex.name}</p>
                <p className="text-xs text-neutral-500">{ex.muscle_group}</p>
              </div>
              <div className="flex items-center gap-2">
                {ex.isPR && (
                  <span className="rounded-full bg-green-500/20 px-2 py-0.5 text-xs font-medium text-green-500">
                    PR
                  </span>
                )}
                {ex.improvement > 0 && (
                  <span className="text-xs font-medium text-green-500">
                    +{ex.improvement.toFixed(1)}%
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // ── Active Workout ──
  if (workout.workoutActive) {
    const currentEx = workout.exercises[workout.currentExIdx];
    const isFirst = workout.currentExIdx === 0;
    const isLast = workout.currentExIdx === workout.exercises.length - 1;
    const clock = (sec: number) =>
      `${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`;
    const resting = workout.timerActive || workout.restTimer > 0;
    return (
      // One page that scrolls as a whole (no scroll box inside a box), and its
      // own background down to the bottom edge.
      <div
        className="fixed inset-0 z-40 flex flex-col overflow-y-auto overscroll-contain bg-neutral-900"
        aria-busy={workout.cancelPending || undefined}
        // iOS does not always scroll a focused field inside a fixed scroller
        // above the keyboard.
        onFocus={(e) => {
          if (e.target instanceof HTMLInputElement)
            setTimeout(() => e.target.scrollIntoView({ block: "center" }), 300);
        }}
      >
        {workout.cancelPending && (
          <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 text-[15px] font-semibold">
            Training wird abgebrochen …
          </div>
        )}
        <header className="sticky top-0 z-10 flex shrink-0 items-center justify-between bg-background px-4 pt-[max(12px,env(safe-area-inset-top))] pb-3">
          <button
            type="button"
            aria-label="Training abbrechen"
            onClick={() => {
              if (
                window.confirm(
                  "Training abbrechen? Die Sätze dieses Trainings werden nicht gespeichert.",
                )
              )
                void workout.cancelWorkout();
            }}
            className="grid h-11 w-11 place-items-center rounded-full bg-ink/10"
          >
            <X className="h-5 w-5" />
          </button>
          <p className="text-[15px] font-semibold tabular-nums">
            {workout.currentExIdx + 1}
            <span className="text-[var(--mute)]"> / {workout.exercises.length}</span>
          </p>
          <button
            type="button"
            onClick={() => {
              if (window.confirm("Training beenden und speichern?")) void workout.finishWorkout();
            }}
            className="h-11 rounded-full bg-cream px-5 text-[15px] font-semibold text-on-cream"
          >
            Fertig
          </button>
        </header>

        {workout.saveError && (
          <p
            role="alert"
            className="mx-4 mb-2 rounded-2xl bg-red-500/15 px-4 py-3 text-[13px] text-red-300"
          >
            {workout.saveError}
          </p>
        )}

        {/* Rest timer, or overall progress when not resting */}
        <section className="flex shrink-0 flex-col items-center bg-background px-4 pt-6 pb-10">
          {resting ? (
            <>
              <p className="text-[72px] leading-none font-bold tracking-tight tabular-nums">
                {clock(workout.restTimer)}
              </p>
              <div className="mt-6 flex items-center gap-4">
                <button
                  type="button"
                  onClick={() => workout.adjustTimer(-15)}
                  className="h-11 rounded-full bg-ink/10 px-4 text-[15px] font-semibold tabular-nums"
                >
                  −15s
                </button>
                <button
                  type="button"
                  onClick={workout.skipTimer}
                  aria-label="Pause überspringen"
                  className="grid h-11 w-16 place-items-center rounded-full bg-ink/10"
                >
                  <SkipForward className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={() => workout.adjustTimer(15)}
                  className="h-11 rounded-full bg-ink/10 px-4 text-[15px] font-semibold tabular-nums"
                >
                  +15s
                </button>
              </div>
            </>
          ) : (
            <>
              <p className="text-[22px] font-bold">{workout.dayLabel}</p>
              <p className="mt-1 text-[15px] text-[var(--mute)] tabular-nums">
                {completedSetsCount} / {totalSetsCount} Sätze
              </p>
              <div className="mt-4 h-1.5 w-48 overflow-hidden rounded-full bg-ink/10">
                <div
                  className="h-full rounded-full bg-cream transition-all duration-300"
                  style={{
                    width: `${totalSetsCount > 0 ? (completedSetsCount / totalSetsCount) * 100 : 0}%`,
                  }}
                />
              </div>
            </>
          )}
        </section>

        {currentEx && (
          <section className="-mt-6 flex-1 rounded-t-[28px] bg-neutral-900 px-5 pt-6">
            <h2 className="text-[24px] leading-tight font-bold">{currentEx.name}</h2>
            <p className="mt-1 text-[15px] text-[var(--mute)]">{currentEx.muscle_group}</p>
            {currentEx.previous_log && currentEx.previous_log.length > 0 && (
              <p className="mt-1 text-[13px] text-[var(--mute)]">
                Letztes Mal:{" "}
                {currentEx.previous_log
                  .map((p) => `${p.weight_kg.toLocaleString("de-DE")}×${p.reps}`)
                  .join(" · ")}
              </p>
            )}

            <div className="mt-5 grid grid-cols-[28px_1fr_1fr_48px] items-center gap-x-3 gap-y-3">
              <span />
              <span className="text-center text-[13px] text-[var(--mute)]">kg</span>
              <span className="text-center text-[13px] text-[var(--mute)]">Wdh.</span>
              <span />
              {currentEx.sets_data.map((set, setIdx) => (
                <div key={setIdx} className="contents">
                  <button
                    type="button"
                    disabled={currentEx.sets_data.length <= 1}
                    onClick={() => {
                      // A stray tap next to the weight field must not lose a set.
                      if (window.confirm(`Satz ${setIdx + 1} entfernen?`))
                        workout.removeSet(workout.currentExIdx, setIdx);
                    }}
                    aria-label={`Satz ${setIdx + 1} entfernen`}
                    className="text-center text-[15px] font-semibold text-[var(--mute)] tabular-nums"
                  >
                    {setIdx + 1}
                  </button>
                  <Input
                    type="number"
                    inputMode="decimal"
                    step="0.5"
                    placeholder="0"
                    aria-label={`Satz ${setIdx + 1} Gewicht`}
                    className="h-12 rounded-2xl border-none bg-ink/10 text-center text-[17px] font-semibold"
                    value={set.weight_kg || ""}
                    onChange={(e) =>
                      workout.updateSet(
                        workout.currentExIdx,
                        setIdx,
                        "weight_kg",
                        Number(e.target.value),
                      )
                    }
                  />
                  <Input
                    type="number"
                    inputMode="numeric"
                    placeholder="0"
                    aria-label={`Satz ${setIdx + 1} Wiederholungen`}
                    className="h-12 rounded-2xl border-none bg-ink/10 text-center text-[17px] font-semibold"
                    value={set.reps || ""}
                    onChange={(e) =>
                      workout.updateSet(
                        workout.currentExIdx,
                        setIdx,
                        "reps",
                        Number(e.target.value),
                      )
                    }
                  />
                  <button
                    type="button"
                    onClick={() => workout.toggleSetComplete(workout.currentExIdx, setIdx)}
                    aria-label={`Satz ${setIdx + 1} ${set.completed ? "offen" : "erledigt"}`}
                    aria-pressed={set.completed}
                    className={`grid h-12 w-12 place-items-center rounded-2xl transition-colors ${
                      set.completed ? "bg-cream text-on-cream" : "bg-ink/10 text-ink/40"
                    }`}
                  >
                    <Check className="h-5 w-5" strokeWidth={2.5} />
                  </button>
                </div>
              ))}
            </div>

            <div className="mt-4 flex gap-3">
              <button
                type="button"
                onClick={() => workout.addSet(workout.currentExIdx)}
                className="flex h-11 items-center gap-1.5 rounded-full bg-ink/10 px-4 text-[15px] font-semibold"
              >
                <Plus className="h-4 w-4" /> Satz
              </button>
              <button
                type="button"
                onClick={() => {
                  const input = prompt("Pausenzeit (Sekunden):", String(workout.restDuration));
                  // "abc" became NaN, which made the rest timer count forever.
                  const seconds = Number(input);
                  if (input && Number.isFinite(seconds) && seconds > 0) {
                    workout.setRestDuration(Math.min(3600, Math.round(seconds)));
                  }
                }}
                aria-label={`Pausenzeit ${clock(workout.restDuration)} ändern`}
                className="h-11 rounded-full bg-ink/10 px-4 text-[15px] font-semibold tabular-nums"
              >
                Pause {clock(workout.restDuration)}
              </button>
            </div>
            <p className="mt-3 text-[13px] text-[var(--mute)]">
              Satznummer antippen, um einen Satz zu entfernen.
            </p>
            <div className="h-28" aria-hidden />
          </section>
        )}

        {/* Previous / next side by side at the thumb */}
        <nav
          aria-label="Übungen"
          className="sticky bottom-0 mt-auto flex shrink-0 gap-3 bg-neutral-900 px-4 pt-3 pb-[max(16px,env(safe-area-inset-bottom))]"
        >
          <button
            type="button"
            onClick={workout.goToPrevExercise}
            disabled={isFirst}
            className="flex h-14 flex-1 items-center justify-center gap-1 rounded-full bg-ink/10 text-[17px] font-semibold disabled:opacity-30"
          >
            <ChevronLeft className="h-5 w-5" /> Zurück
          </button>
          {isLast ? (
            <button
              type="button"
              onClick={() => {
                if (window.confirm("Training beenden und speichern?")) void workout.finishWorkout();
              }}
              className="flex h-14 flex-[2] items-center justify-center gap-1 rounded-full bg-cream text-[17px] font-semibold text-on-cream"
            >
              <Check className="h-5 w-5" /> Training beenden
            </button>
          ) : (
            <button
              type="button"
              onClick={workout.goToNextExercise}
              className="flex h-14 flex-[2] items-center justify-center gap-1 rounded-full bg-cream text-[17px] font-semibold text-on-cream"
            >
              Nächste Übung <ChevronRight className="h-5 w-5" />
            </button>
          )}
        </nav>
      </div>
    );
  }

  // ── Day Selection ──
  return (
    <div className="px-4 pb-6">
      <PageHeader className="-mx-4 pb-2" back="/sport" kicker="Loggen" title="Training" />
      {availableDays.length === 0 ? (
        <p className="py-12 text-center text-[15px] text-[var(--mute)]">
          Kein aktiver Trainingsplan. Erstelle zuerst einen Plan.
        </p>
      ) : (
        <section aria-labelledby="day-heading">
          <h2 id="day-heading" className="text-[15px] text-[var(--mute)]">
            Welcher Tag?
          </h2>
          <div className="mt-3 flex flex-col gap-2">
            {availableDays.map((d) => (
              <button
                key={d}
                type="button"
                aria-pressed={selectedDay === d}
                className={`h-14 rounded-[20px] px-5 text-left text-[17px] font-semibold transition-colors ${
                  selectedDay === d ? "bg-cream text-on-cream" : "bg-ink/10"
                }`}
                onClick={() => setSelectedDay(d)}
              >
                {d}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={handleStartWorkout}
            disabled={!selectedDay}
            className="mt-4 flex h-14 w-full items-center justify-center gap-2 rounded-full bg-cream text-[17px] font-semibold text-on-cream disabled:opacity-30"
          >
            <Play className="h-5 w-5" /> Training starten
          </button>
        </section>
      )}

      {history.length > 0 && (
        <section aria-labelledby="history-heading" className="mt-10">
          <h2 id="history-heading" className="text-[22px] font-bold">
            Letzte Trainings
          </h2>
          {history.map((day) => (
            <div key={day.date} className="mt-6">
              <h3 className="text-[15px] font-semibold text-[var(--mute)]">
                {new Date(day.date + "T00:00:00").toLocaleDateString("de-DE", {
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                })}
              </h3>
              <ul className="mt-2 divide-y divide-ink/10">
                {day.exercises.map((ex) => {
                  const top = Math.max(0, ...ex.sets.map((st) => st.weight_kg));
                  return (
                    <li key={ex.id} className="flex min-h-[60px] items-center gap-3 py-2">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[17px] font-semibold">{ex.name}</p>
                        <p className="text-[13px] text-[var(--mute)]">
                          {ex.sets.length} {ex.sets.length === 1 ? "Satz" : "Sätze"}
                          {top > 0 && ` · bis ${top} kg`}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => deleteLog(ex.id, ex.name)}
                        aria-label={`${ex.name} löschen`}
                        className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-ink/30 active:text-red-400"
                      >
                        <Trash2 className="h-[18px] w-[18px]" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
