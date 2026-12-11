import { type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { Check, Dumbbell, Flame, TrendingUp } from "lucide-react";
import { cn, todayString } from "@/lib/utils";
import type { GarminHealthData } from "@/lib/garmin-service";
import { hoursMinutes, hrvStatus, latestValue, series, type Pick } from "@/lib/garmin-summary";
import { Num, de } from "@/components/glass/num";
import { layoutDots, matrixNumber } from "@/components/glass/dot-matrix-glyphs";
import { Bars, Phases, Ring, Ticks, Trend, Wave } from "@/components/glass/instruments";
import type { WidgetId, WidgetSize } from "@/lib/dashboard-layout";
import { WidgetCard, type WidgetColor } from "./widget-card";
import type { DashboardData, DataSource } from "./use-dashboard-data";
import type { WidgetState } from "./widget-card";

export interface WidgetProps {
  size: WidgetSize;
  editing: boolean;
  data: DashboardData;
  state: (source: DataSource) => WidgetState;
  reload: () => void;
  toggleTodo: (todo: DashboardData["todos"][number]) => void;
  todoError: boolean;
}

// Room for the numeral (without its unit) per size, and the largest dot that
// still looks like the rest of the set. Long numbers step the dot down so
// "10482" fits a small tile instead of overflowing it.
const NUM_ROOM: Record<WidgetSize, { w: number; max: number }> = {
  s: { w: 108, max: 5 },
  m: { w: 150, max: 6 },
  l: { w: 270, max: 8 },
};
// The room above is for a 393pt phone; narrower phones (SE, 320pt) get
// proportionally less, and one dot size smaller so the shorter rows breathe.
// GRID_INSET = the grid's side padding (px-4, twice) plus its gap (gap-3) in
// dashboard-page.tsx. The page re-renders on resize, so this stays current.
const GRID_INSET = 44;
const cellScale = () =>
  typeof window === "undefined" ? 1 : Math.min(1, (window.innerWidth - GRID_INSET) / 2 / 174.5);
/** Small tiles on narrow phones only fit the numeral, not an instrument too. */
const tight = (size: WidgetSize) => size === "s" && cellScale() < 0.9;
function dotFor(text: string, size: WidgetSize, max = NUM_ROOM[size].max): number {
  const scale = cellScale();
  const room = NUM_ROOM[size].w * scale;
  const top = scale < 0.9 ? max - 1 : max;
  for (let dot = top; dot > 2; dot--) {
    if (layoutDots(text, dot, dot * 0.36).width <= room) return dot;
  }
  return 2;
}

/** Number plus instrument, stacked in small/large and side by side in medium. */
function Mid({ size, children }: { size: WidgetSize; children: ReactNode }) {
  return (
    <div
      className={cn(
        "w-mid",
        size === "m" && "w-mid--row",
        size === "l" && "w-mid--large",
        tight(size) && "w-mid--tight",
      )}
    >
      {children}
    </div>
  );
}

/** Detail figures shown only in the large size. */
function Stats({ items }: { items: [label: string, value: string][] }) {
  return (
    <dl className="w-stats">
      {items.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

const dayLabel = (date: string) =>
  date === todayString()
    ? "Heute"
    : new Date(`${date}T12:00:00`).toLocaleDateString("de-DE", { day: "numeric", month: "short" });

function Kalorien({ size, editing, data, state, reload }: WidgetProps) {
  const { calories, protein, carbs, fat, goal, burned } = data.nutrition;
  const left = goal - calories;
  const text = String(Math.round(calories));
  return (
    <WidgetCard
      color="red"
      title="Kalorien"
      sub={burned > 0 && size !== "s" ? `Heute · +${de(burned)} Sport` : "Heute"}
      to="/ernaehrung"
      editing={editing}
      state={state("nutrition")}
      onRetry={reload}
      foot={
        calories === 0 ? (
          <span>{size === "s" ? "Noch leer" : "Noch nichts eingetragen"}</span>
        ) : (
          <>
            <span>{left >= 0 ? `${de(left)} übrig` : `${de(-left)} drüber`}</span>
            {size === "m" && (
              <span>
                P {Math.round(protein)} · K {Math.round(carbs)} · F {Math.round(fat)}
              </span>
            )}
          </>
        )
      }
    >
      <Mid size={size}>
        <Num text={text} unit="kcal" dot={dotFor(text, size)} label={`${de(calories)} kcal`} />
        <div className="w-scale" role="img" aria-label={`Ziel ${de(goal)} kcal`}>
          {size !== "s" && <span>0</span>}
          <Ticks value={calories / goal} count={size === "s" ? 31 : 61} />
          {size !== "s" && <span>{de(goal)}</span>}
        </div>
        {size === "l" && (
          <Stats
            items={[
              ["Protein", `${Math.round(protein)} g`],
              ["Kohlenh.", `${Math.round(carbs)} g`],
              ["Fett", `${Math.round(fat)} g`],
            ]}
          />
        )}
      </Mid>
    </WidgetCard>
  );
}

function Wasser({ size, editing, data, state, reload }: WidgetProps) {
  const { ml, goalMl } = data.water;
  const pct = goalMl > 0 ? ml / goalMl : 0;
  const text = matrixNumber(ml / 1000, 1);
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
      <Mid size={size}>
        <Num text={text} unit="L" dot={dotFor(text, size)} label={`${text} Liter`} />
        <Wave value={pct} />
        {size === "l" && (
          <Stats
            items={[
              ["Getrunken", `${de(ml)} ml`],
              ["Ziel", `${de(goalMl)} ml`],
              ["Erreicht", `${Math.min(999, Math.round(pct * 100))} %`],
            ]}
          />
        )}
      </Mid>
    </WidgetCard>
  );
}

function Gewicht({ size, editing, data, state, reload }: WidgetProps) {
  const weights = data.weights;
  const latest = weights[0];
  const oldest = weights[weights.length - 1];
  const delta = latest && oldest && weights.length > 1 ? latest.weight_kg - oldest.weight_kg : null;
  const deltaText =
    delta === null
      ? null
      : `${delta > 0 ? "+" : delta < 0 ? "−" : "±"}${matrixNumber(Math.abs(delta), 1)}`;
  const text = latest ? matrixNumber(latest.weight_kg, 1) : "-";
  const values = weights.map((w) => w.weight_kg);
  return (
    <WidgetCard
      color="yellow"
      title="Gewicht"
      sub={latest ? dayLabel(latest.date) : undefined}
      to="/sport/gewicht"
      editing={editing}
      state={state("weight")}
      onRetry={reload}
      foot={
        latest ? (
          <>
            <span>{weights.length} Einträge</span>
            {deltaText && <span>{deltaText}</span>}
          </>
        ) : (
          <span>Noch kein Eintrag</span>
        )
      }
    >
      <Mid size={size}>
        <Num
          text={text}
          unit={latest ? "kg" : undefined}
          dot={dotFor(text, size, size === "s" ? 4 : undefined)}
          label={latest ? `${text} Kilogramm` : "Kein Gewicht"}
        />
        {weights.length > 1 && <Trend values={[...values].reverse()} />}
        {size === "l" && latest && weights.length > 1 && (
          <Stats
            items={[
              ["Tiefst", `${matrixNumber(Math.min(...values), 1)} kg`],
              ["Höchst", `${matrixNumber(Math.max(...values), 1)} kg`],
              ["Verlauf", `${deltaText} kg`],
            ]}
          />
        )}
      </Mid>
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
      sub={tight(size) && n > 0 ? `${n} Übungen` : "Heute"}
      to="/sport"
      controls
      editing={editing}
      state={state("training")}
      onRetry={reload}
      foot={
        // Small: the numeral already says it and the button needs the room.
        size === "s" ? undefined : (
          <span>
            {n === 0
              ? "Noch nicht trainiert"
              : n === 1
                ? "1 Übung geloggt"
                : `${n} Übungen geloggt`}
          </span>
        )
      }
    >
      <Mid size={size}>
        {/* Narrow small tile: the count moves to the subtitle, the button stays. */}
        {!tight(size) && (
          <Num text={String(n)} dot={dotFor(String(n), size)} label={`${n} Übungen`} />
        )}
        <button
          type="button"
          className={cn("w-go", size === "l" && "w-full")}
          disabled={editing}
          onClick={() => navigate("/sport/loggen")}
        >
          {size === "s" ? "Starten" : n > 0 ? "Weiter trainieren" : "Training starten"}
        </button>
      </Mid>
    </WidgetCard>
  );
}

function Routinen({ size, editing, data, state, reload }: WidgetProps) {
  const { total, done, items } = data.routines;
  const open = items.find((i) => !i.done);
  // The ring is absolutely sized from its box, so the box sets the size.
  const ring = (box: string) => (
    <div className={cn("relative grid place-items-center", box)}>
      <Ring done={done} total={total} />
      <Num text={`${done}/${total}`} dot={3} label={`${done} von ${total} erledigt`} />
    </div>
  );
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
      {size === "s" ? (
        <div className="w-mid">{ring("h-full w-full")}</div>
      ) : (
        <div className={cn("w-mid", size === "m" ? "w-mid--row" : "w-mid--large")}>
          {ring(
            size === "m" ? "aspect-square h-full max-h-[104px] flex-none" : "h-[110px] w-[110px]",
          )}
          {items.length > 0 && (
            <ul className="w-list">
              {items.slice(0, size === "l" ? 4 : cellScale() < 0.95 ? 2 : 3).map((r, i) => (
                <li key={i} className={cn(r.done && "done")}>
                  <span className="dot" aria-hidden />
                  <span className="truncate">{r.name}</span>
                  <span className="sr-only">{r.done ? "erledigt" : "offen"}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </WidgetCard>
  );
}

function Todos({ size, editing, data, state, reload, toggleTodo, todoError }: WidgetProps) {
  const todos = data.todos;
  const doneCount = todos.filter((t) => t.completed).length;
  // A medium row is ~160-220px tall depending on the phone: two todos on a
  // normal phone, one on a narrow one, and the error line takes one slot.
  const rows = size === "l" ? 6 : cellScale() < 0.95 ? 1 : 2;
  const shown = todos.slice(0, todoError ? rows - 1 : rows);
  return (
    <WidgetCard
      color="orange"
      title="Todos"
      sub={todos.length && size !== "s" ? `${doneCount} von ${todos.length} erledigt` : "Heute"}
      to="/sport/todos"
      controls={size !== "s"}
      editing={editing}
      state={state("todos")}
      onRetry={reload}
      foot={size === "s" && todos.length === 0 ? <span>Keine für heute</span> : undefined}
    >
      {size === "s" ? (
        todos.length > 0 && (
          <div className="w-mid">
            <Num
              text={`${doneCount}/${todos.length}`}
              dot={dotFor(`${doneCount}/${todos.length}`, "s", 4)}
              label={`${doneCount} von ${todos.length} erledigt`}
            />
            <Bars value={todos.length ? doneCount / todos.length : 0} />
          </div>
        )
      ) : (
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
                key={`${t.table}:${t.id}`}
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
          {size === "l" && todos.length > shown.length && (
            <p className="mt-auto text-[13px] font-semibold text-white/56">
              +{todos.length - shown.length} weitere
            </p>
          )}
        </div>
      )}
    </WidgetCard>
  );
}

/**
 * Shared frame for the Garmin widgets: picks the newest value, and when there
 * is none says when the watch last synced, which is the usual reason.
 */
function GarminWidget({
  size,
  editing,
  data,
  state,
  reload,
  color,
  title,
  pick,
  render,
}: WidgetProps & {
  color: WidgetColor;
  title: string;
  pick: Pick;
  render: (v: { value: number; day: GarminHealthData; trend: number[] }) => {
    num: string;
    unit?: string;
    label: string;
    instrument: ReactNode;
    foot: ReactNode;
    stats?: [string, string][];
  };
}) {
  const latest = latestValue(data.garmin, pick);
  const view = latest
    ? render({ value: latest.value, day: latest.data, trend: series(data.garmin, pick) })
    : null;
  const lastSync = data.garmin
    .map((e) => e.data?.device_last_sync)
    .filter((v): v is string => !!v)
    .sort()
    .at(-1);
  const syncDate = lastSync ? new Date(lastSync) : null;
  const syncText =
    syncDate && !Number.isNaN(syncDate.getTime())
      ? syncDate.toLocaleDateString("de-DE", { day: "numeric", month: "short" })
      : null;
  // The date is the point of this line, so it must survive the ellipsis.
  const emptyFoot = syncText
    ? size === "s"
      ? `Sync ${syncText}`
      : `Uhr zuletzt synchronisiert ${syncText}`
    : "Keine Werte";
  return (
    <WidgetCard
      color={color}
      title={title}
      sub={latest ? dayLabel(latest.date) : "Garmin"}
      editing={editing}
      state={state("garmin")}
      onRetry={reload}
      foot={view ? view.foot : <span>{emptyFoot}</span>}
    >
      <Mid size={size}>
        {view ? (
          <>
            <Num text={view.num} unit={view.unit} dot={dotFor(view.num, size)} label={view.label} />
            {view.instrument}
            {size === "l" && view.stats && <Stats items={view.stats} />}
          </>
        ) : (
          <Num text="-" dot={dotFor("-", size)} label={`${title}: keine Werte`} />
        )}
      </Mid>
    </WidgetCard>
  );
}

const nonNegative = (v: number | null | undefined) => (v != null && v >= 0 ? v : null);
const avg = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0);

function Erholung(p: WidgetProps) {
  return (
    <GarminWidget
      {...p}
      color="teal"
      title="Body Battery"
      pick={(d) => d.daily?.body_battery_high}
      render={({ value, day }) => {
        const sleep = day.sleep?.duration_sec;
        return {
          num: String(value),
          unit: "%",
          label: `Body Battery ${value} Prozent`,
          instrument: <Bars value={value / 100} />,
          foot: (
            <>
              <span>Hoch {value}</span>
              {day.daily?.body_battery_low != null && (
                <span>Tief {day.daily.body_battery_low}</span>
              )}
            </>
          ),
          stats: [
            [
              "Tiefst",
              day.daily?.body_battery_low != null ? `${day.daily.body_battery_low} %` : "–",
            ],
            ["Schlaf", sleep != null ? hoursMinutes(sleep) : "–"],
            [
              "Stress",
              nonNegative(day.daily?.avg_stress) != null ? String(day.daily?.avg_stress) : "–",
            ],
          ],
        };
      }}
    />
  );
}

function Ruhepuls(p: WidgetProps) {
  return (
    <GarminWidget
      {...p}
      color="rose"
      title="Ruhepuls"
      pick={(d) => d.heart_rate?.resting ?? d.daily?.resting_hr}
      render={({ value, day, trend }) => ({
        num: String(value),
        unit: "bpm",
        label: `Ruhepuls ${value} Schläge pro Minute`,
        instrument: trend.length > 1 ? <Trend values={trend} /> : null,
        foot: <span>{trend.length > 1 ? `Ø 7 Tage ${Math.round(avg(trend))}` : "Ruhepuls"}</span>,
        stats: [
          ["Min", day.heart_rate?.min != null ? String(day.heart_rate.min) : "–"],
          ["Max", day.heart_rate?.max != null ? String(day.heart_rate.max) : "–"],
          ["Ø 7 Tage", trend.length ? String(Math.round(avg(trend))) : "–"],
        ],
      })}
    />
  );
}

function Hrv(p: WidgetProps) {
  return (
    <GarminWidget
      {...p}
      color="cyan"
      title="HRV"
      pick={(d) => d.hrv?.last_night}
      render={({ value, day, trend }) => {
        const lo = day.hrv?.baseline_balanced_low;
        const hi = day.hrv?.baseline_balanced_upper;
        return {
          num: String(Math.round(value)),
          unit: "ms",
          label: `HRV letzte Nacht ${Math.round(value)} Millisekunden`,
          instrument: trend.length > 1 ? <Trend values={trend} /> : null,
          foot: <span>{hrvStatus(day.hrv?.status) ?? "Letzte Nacht"}</span>,
          stats: [
            ["Wochen-Ø", day.hrv?.weekly_avg != null ? `${day.hrv.weekly_avg} ms` : "–"],
            ["Normal", lo != null && hi != null ? `${lo}–${hi}` : "–"],
            [
              "5-Min-Hoch",
              day.hrv?.last_night_5min_high != null ? `${day.hrv.last_night_5min_high}` : "–",
            ],
          ],
        };
      }}
    />
  );
}

function Schlaf(p: WidgetProps) {
  return (
    <GarminWidget
      {...p}
      color="indigo"
      title="Schlaf"
      pick={(d) => d.sleep?.duration_sec}
      render={({ value, day }) => {
        const s = day.sleep;
        const phases = [s?.deep_sec ?? 0, s?.light_sec ?? 0, s?.rem_sec ?? 0, s?.awake_sec ?? 0];
        const t = (v: number | null | undefined) => (v != null ? hoursMinutes(v) : "–");
        return {
          num: hoursMinutes(value),
          unit: "h",
          label: `Schlaf ${hoursMinutes(value).replace(":", " Stunden ")} Minuten`,
          instrument: phases.some((x) => x > 0) ? <Phases values={phases} /> : null,
          foot: (
            <>
              <span>Tief {t(s?.deep_sec)}</span>
              <span>REM {t(s?.rem_sec)}</span>
            </>
          ),
          stats: [
            ["Leicht", t(s?.light_sec)],
            ["Wach", t(s?.awake_sec)],
            ["Score", s?.score != null ? String(s.score) : "–"],
          ],
        };
      }}
    />
  );
}

function Stress(p: WidgetProps) {
  return (
    <GarminWidget
      {...p}
      color="amber"
      title="Stress"
      // Garmin reports -1/-2 when there was too little data for a level.
      pick={(d) => nonNegative(d.stress?.avg ?? d.daily?.avg_stress)}
      render={({ value, day }) => {
        const s = day.stress;
        const t = (v: number | null | undefined) => (v != null ? hoursMinutes(v) : "–");
        const level =
          value < 26 ? "Ruhig" : value < 51 ? "Niedrig" : value < 76 ? "Mittel" : "Hoch";
        return {
          num: String(value),
          label: `Stress Durchschnitt ${value} von 100`,
          instrument: <Bars value={value / 100} />,
          foot: <span>{level}</span>,
          stats: [
            ["Ruhe", t(s?.rest_stress_duration_sec)],
            ["Mittel", t(s?.medium_stress_duration_sec)],
            ["Hoch", t(s?.high_stress_duration_sec)],
          ],
        };
      }}
    />
  );
}

const STEP_GOAL = 10000;

function Schritte(p: WidgetProps) {
  return (
    <GarminWidget
      {...p}
      color="lime"
      title="Schritte"
      pick={(d) => d.daily?.steps}
      render={({ value, day }) => {
        const dly = day.daily;
        const intensity =
          dly?.moderate_intensity_min == null && dly?.vigorous_intensity_min == null
            ? null
            : (dly?.moderate_intensity_min ?? 0) + (dly?.vigorous_intensity_min ?? 0);
        return {
          num: String(value),
          label: `${de(value)} Schritte`,
          instrument: <Ticks value={value / STEP_GOAL} count={p.size === "s" ? 31 : 61} />,
          foot: (
            <span>{value >= STEP_GOAL ? "Ziel erreicht" : `Noch ${de(STEP_GOAL - value)}`}</span>
          ),
          stats: [
            [
              "Distanz",
              dly?.distance_m != null ? `${matrixNumber(dly.distance_m / 1000, 1)} km` : "–",
            ],
            ["Etagen", dly?.floors_climbed != null ? String(dly.floors_climbed) : "–"],
            ["Intensiv", intensity != null ? `${intensity} min` : "–"],
          ],
        };
      }}
    />
  );
}

function Schnellzugriff({ size, editing }: WidgetProps) {
  const navigate = useNavigate();
  const action = (label: string, icon: ReactNode, to: string) => (
    <button
      type="button"
      disabled={editing}
      onClick={() => navigate(to)}
      className={cn(
        "flex min-h-11 flex-1 items-center justify-center gap-2 rounded-2xl bg-white/10 font-semibold",
        size === "l" ? "flex-row text-[15px]" : "flex-col",
        size === "s" ? "text-[11px]" : "text-[13px]",
      )}
    >
      {icon}
      {size === "s" ? <span className="sr-only">{label}</span> : label}
    </button>
  );
  return (
    <WidgetCard color="slate" title="Schnellzugriff" editing={editing}>
      <div className={cn("mt-3 flex flex-1 gap-2", size === "l" && "flex-col")}>
        {action("Training", <Dumbbell className="h-5 w-5" aria-hidden />, "/sport/loggen")}
        {action("Essen", <Flame className="h-5 w-5" aria-hidden />, "/ernaehrung")}
        {action(
          size === "s" ? "Stats" : "Fortschritt",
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
  erholung: { name: "Body Battery (Garmin)", color: "teal", Component: Erholung },
  ruhepuls: { name: "Ruhepuls (Garmin)", color: "rose", Component: Ruhepuls },
  hrv: { name: "HRV (Garmin)", color: "cyan", Component: Hrv },
  schlaf: { name: "Schlaf (Garmin)", color: "indigo", Component: Schlaf },
  stress: { name: "Stress (Garmin)", color: "amber", Component: Stress },
  schritte: { name: "Schritte (Garmin)", color: "lime", Component: Schritte },
  schnellzugriff: { name: "Schnellzugriff", color: "slate", Component: Schnellzugriff },
};
