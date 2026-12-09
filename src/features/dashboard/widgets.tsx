import { useEffect, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { Check, Dumbbell, Flame, TrendingUp } from "lucide-react";
import { cn, daysFromToday, todayString } from "@/lib/utils";
import { getGarminData, type GarminHealthData } from "@/lib/garmin-service";
import { DotMatrix } from "@/components/glass/dot-matrix";
import { matrixNumber } from "@/components/glass/dot-matrix-glyphs";
import { Bars, Ring, Ticks, Trend, Wave } from "@/components/glass/instruments";
import type { WidgetId, WidgetSize } from "@/lib/dashboard-layout";
import { WidgetCard, type WidgetColor, type WidgetState } from "./widget-card";
import type { DashboardData, DataSource } from "./use-dashboard-data";

export interface WidgetProps {
  size: WidgetSize;
  editing: boolean;
  data: DashboardData;
  state: (source: DataSource) => WidgetState;
  reload: () => void;
  toggleTodo: (todo: DashboardData["todos"][number]) => void;
  todoError: boolean;
}

const de = (n: number) => n.toLocaleString("de-DE");

/** Numeral with its unit set small and high, like the references. */
function Num({
  text,
  unit,
  dot,
  label,
}: {
  text: string;
  unit?: string;
  dot: number;
  label: string;
}) {
  return (
    <div className="w-num">
      <DotMatrix text={text} dot={dot} gap={dot * 0.36} label={label} />
      {unit && <sup aria-hidden="true">{unit}</sup>}
    </div>
  );
}

function Kalorien({ size, editing, data, state, reload }: WidgetProps) {
  const { calories, protein, carbs, fat, goal } = data.nutrition;
  const left = goal - calories;
  return (
    <WidgetCard
      color="red"
      title="Kalorien"
      sub="Heute"
      to="/ernaehrung"
      editing={editing}
      state={state("nutrition")}
      onRetry={reload}
      foot={
        calories === 0 ? (
          <span>Noch nichts eingetragen</span>
        ) : (
          <>
            <span>{left >= 0 ? `${de(left)} übrig` : `${de(-left)} drüber`}</span>
            <span>
              P {Math.round(protein)} · K {Math.round(carbs)} · F {Math.round(fat)}
            </span>
          </>
        )
      }
    >
      <div className="w-mid">
        <Num
          text={String(Math.round(calories))}
          unit="kcal"
          dot={size === "l" ? 7 : 5}
          label={`${de(calories)} kcal`}
        />
        <div className="w-scale" aria-label={`Ziel ${de(goal)} kcal`}>
          <span>0</span>
          <Ticks value={calories / goal} />
          <span>{de(goal)}</span>
        </div>
      </div>
    </WidgetCard>
  );
}

function Wasser({ editing, data, state, reload }: WidgetProps) {
  const { ml, goalMl } = data.water;
  const pct = ml / goalMl;
  return (
    <WidgetCard
      color="blue"
      title="Wasser"
      sub={`Ziel ${matrixNumber(goalMl / 1000, 1)} L`}
      to="/ernaehrung"
      editing={editing}
      state={state("water")}
      onRetry={reload}
      foot={
        <span>
          {ml === 0
            ? "Noch nichts getrunken"
            : pct >= 1
              ? "Ziel erreicht"
              : `Noch ${matrixNumber((goalMl - ml) / 1000, 1)} L`}
        </span>
      }
    >
      <div className="w-mid">
        <Num
          text={matrixNumber(ml / 1000, 1)}
          unit="L"
          dot={5}
          label={`${matrixNumber(ml / 1000, 1)} Liter`}
        />
        <Wave value={pct} />
      </div>
    </WidgetCard>
  );
}

function Gewicht({ editing, data, state, reload }: WidgetProps) {
  const weights = data.weights;
  const latest = weights[0];
  const oldest = weights[weights.length - 1];
  const delta = latest && oldest && weights.length > 1 ? latest.weight_kg - oldest.weight_kg : null;
  const when =
    latest?.date === todayString()
      ? "Heute"
      : latest
        ? new Date(`${latest.date}T12:00:00`).toLocaleDateString("de-DE", {
            day: "numeric",
            month: "short",
          })
        : undefined;
  return (
    <WidgetCard
      color="yellow"
      title="Gewicht"
      sub={when}
      to="/sport/gewicht"
      editing={editing}
      state={state("weight")}
      onRetry={reload}
      foot={
        latest ? (
          <>
            <span>{weights.length} Einträge</span>
            {delta !== null && (
              <span>{`${delta > 0 ? "+" : delta < 0 ? "−" : "±"}${matrixNumber(Math.abs(delta), 1)}`}</span>
            )}
          </>
        ) : (
          <span>Noch kein Eintrag</span>
        )
      }
    >
      <div className="w-mid">
        {latest ? (
          <>
            <Num
              text={matrixNumber(latest.weight_kg, 1)}
              unit="kg"
              dot={4}
              label={`${matrixNumber(latest.weight_kg, 1)} Kilogramm`}
            />
            {weights.length > 1 && (
              <Trend values={[...weights].reverse().map((w) => w.weight_kg)} />
            )}
          </>
        ) : (
          <Num text="-" dot={4} label="Kein Gewicht" />
        )}
      </div>
    </WidgetCard>
  );
}

function Training({ size, editing, data, state, reload }: WidgetProps) {
  const navigate = useNavigate();
  const n = data.trainingCount;
  return (
    <WidgetCard
      color="green"
      title="Training"
      sub="Heute"
      to="/sport"
      controls
      editing={editing}
      state={state("training")}
      onRetry={reload}
      foot={
        <span>
          {n === 0 ? "Noch nicht trainiert" : n === 1 ? "1 Übung geloggt" : `${n} Übungen geloggt`}
        </span>
      }
    >
      <div className={cn("w-mid", size === "m" && "flex-row! justify-between!")}>
        <Num text={String(n)} unit="Übungen" dot={5} label={`${n} Übungen`} />
        <button
          type="button"
          className="w-go"
          disabled={editing}
          onClick={() => navigate("/sport/loggen")}
        >
          {size === "m" ? (n > 0 ? "Weiter trainieren" : "Training starten") : "Starten"}
        </button>
      </div>
    </WidgetCard>
  );
}

function Routinen({ editing, data, state, reload }: WidgetProps) {
  const { total, done, items } = data.routines;
  const open = items.find((i) => !i.done);
  return (
    <WidgetCard
      color="violet"
      title="Routinen"
      sub="Heute"
      to="/sport/todos"
      editing={editing}
      state={state("routines")}
      onRetry={reload}
      foot={
        <span>
          {total === 0 ? "Keine für heute" : open ? `Offen: ${open.name}` : "Alles erledigt"}
        </span>
      }
    >
      <div className="w-mid relative">
        <Ring done={done} total={total} />
        <Num text={`${done}/${total}`} dot={3} label={`${done} von ${total} erledigt`} />
      </div>
    </WidgetCard>
  );
}

function Todos({ size, editing, data, state, reload, toggleTodo, todoError }: WidgetProps) {
  const todos = data.todos;
  const shown = todos.slice(0, size === "l" ? 6 : 3);
  const doneCount = todos.filter((t) => t.completed).length;
  return (
    <WidgetCard
      color="orange"
      title="Todos"
      sub={todos.length ? `${doneCount} von ${todos.length} erledigt` : "Heute"}
      to="/sport/todos"
      controls
      editing={editing}
      state={state("todos")}
      onRetry={reload}
    >
      <div className="mt-3 flex min-h-0 flex-1 flex-col gap-1">
        {todoError && (
          <p role="alert" className="text-[13px] font-semibold text-white">
            Änderung konnte nicht gespeichert werden.
          </p>
        )}
        {todos.length === 0 ? (
          <p className="mt-auto text-[13px] font-semibold text-white/56">Keine Todos für heute</p>
        ) : (
          shown.map((t) => (
            <button
              key={t.id}
              type="button"
              disabled={editing}
              onClick={() => toggleTodo(t)}
              aria-pressed={t.completed}
              className="flex min-h-11 items-center gap-3 text-left text-[15px] font-semibold"
            >
              <span
                className={cn(
                  "grid h-[22px] w-[22px] shrink-0 place-items-center rounded-full border-[1.5px] border-white/60",
                  t.completed && "border-[var(--marker)] bg-[var(--marker)] text-black",
                )}
              >
                {t.completed && <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden />}
              </span>
              <span className={cn("truncate", t.completed && "text-white/50 line-through")}>
                {t.title}
              </span>
            </button>
          ))
        )}
      </div>
    </WidgetCard>
  );
}

function Erholung({ editing }: WidgetProps) {
  const [health, setHealth] = useState<GarminHealthData | null>(null);
  const [state, setState] = useState<WidgetState | "empty">("loading");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let cancelled = false;
    getGarminData(daysFromToday(-7), todayString())
      .then((entries) => {
        if (cancelled) return;
        // Today is often still incomplete; take the newest day with a real value.
        const latest = entries
          .sort((a, b) => b.date.localeCompare(a.date))
          .find(
            (e) => e.data?.daily?.body_battery_high != null || e.data?.daily?.resting_hr != null,
          );
        setHealth(latest?.data ?? null);
        setState(latest ? "ready" : "empty");
      })
      .catch((err: unknown) => {
        console.error(err);
        if (!cancelled) setState("error");
      });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const bb = health?.daily?.body_battery_high ?? null;
  const sleep = health?.sleep?.duration_sec;
  const rhr = health?.daily?.resting_hr ?? health?.heart_rate?.resting;
  return (
    <WidgetCard
      color="teal"
      title="Erholung"
      sub="Garmin"
      editing={editing}
      state={state === "empty" ? "ready" : state}
      onRetry={() => {
        setState("loading");
        setAttempt((a) => a + 1);
      }}
      foot={
        state === "empty" ? (
          <span>Keine Werte der letzten 7 Tage</span>
        ) : (
          <>
            {sleep != null && (
              <span>{`Schlaf ${Math.floor(sleep / 3600)}:${String(Math.round((sleep % 3600) / 60)).padStart(2, "0")}`}</span>
            )}
            {rhr != null && <span>RP {rhr}</span>}
          </>
        )
      }
    >
      <div className="w-mid">
        {bb != null ? (
          <>
            <Num text={String(bb)} unit="%" dot={5} label={`Body Battery ${bb} Prozent`} />
            <Bars value={bb / 100} />
          </>
        ) : (
          <Num text="-" dot={5} label="Keine Body Battery" />
        )}
      </div>
    </WidgetCard>
  );
}

function Schnellzugriff({ editing }: WidgetProps) {
  const navigate = useNavigate();
  const action = (label: string, icon: ReactNode, to: string) => (
    <button
      type="button"
      disabled={editing}
      onClick={() => navigate(to)}
      className="flex min-h-11 flex-1 flex-col items-center justify-center gap-2 rounded-2xl bg-white/10 text-[13px] font-semibold"
    >
      {icon}
      {label}
    </button>
  );
  return (
    <WidgetCard color="slate" title="Schnellzugriff" editing={editing}>
      <div className="mt-3 flex flex-1 gap-2">
        {action("Training", <Dumbbell className="h-5 w-5" aria-hidden />, "/sport/loggen")}
        {action("Essen", <Flame className="h-5 w-5" aria-hidden />, "/ernaehrung")}
        {action(
          "Fortschritt",
          <TrendingUp className="h-5 w-5" aria-hidden />,
          "/sport/statistiken",
        )}
      </div>
    </WidgetCard>
  );
}

/** Name, colour (for the add sheet) and component of every widget. */
export const WIDGETS: Record<
  WidgetId,
  { name: string; color: WidgetColor; Component: (p: WidgetProps) => ReactNode }
> = {
  kalorien: { name: "Kalorien", color: "red", Component: Kalorien },
  wasser: { name: "Wasser", color: "blue", Component: Wasser },
  gewicht: { name: "Gewicht", color: "yellow", Component: Gewicht },
  training: { name: "Training", color: "green", Component: Training },
  routinen: { name: "Routinen", color: "violet", Component: Routinen },
  todos: { name: "Todos", color: "orange", Component: Todos },
  erholung: { name: "Erholung (Garmin)", color: "teal", Component: Erholung },
  schnellzugriff: { name: "Schnellzugriff", color: "slate", Component: Schnellzugriff },
};
