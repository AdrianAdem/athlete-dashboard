import { useState, useEffect, useCallback } from "react";
import { useChartColors } from "@/lib/theme";
import { PageHeader } from "@/components/glass/page-header";
import { Num, signed } from "@/components/glass/num";
import { Trend } from "@/components/glass/instruments";
import { matrixNumber } from "@/components/glass/dot-matrix-glyphs";
import { WidgetCard } from "@/features/dashboard/widget-card";
import { GlassButton } from "@/components/glass/glass-button";
import { Plus } from "lucide-react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";
import { supabase } from "@/lib/supabase";
import { uid } from "@/lib/auth";
import { todayString, toLocalDateString } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { SwipeRow } from "@/components/ui/swipe-row";
import { Textarea } from "@/components/ui/textarea";
import type { WeightLog } from "@/types/database";

type TimeRange = "7" | "30" | "90" | "365";

// Plausible ranges, checked where the user types. One mistyped "820" instead of
// "82.0" used to wreck the chart and, through the body-weight-based protein
// goal, the macro targets.
const LIMITS = {
  weight: { min: 30, max: 300, label: "Gewicht (kg)" },
  bodyFat: { min: 2, max: 60, label: "Körperfett (%)" },
  muscle: { min: 10, max: 150, label: "Muskelmasse (kg)" },
  waist: { min: 40, max: 200, label: "Bauchumfang (cm)" },
} as const;

function outOfRange(value: string | number, limit: { min: number; max: number }) {
  if (value === "" || value === 0) return false;
  const n = Number(value);
  return !Number.isFinite(n) || n < limit.min || n > limit.max;
}

export function WeightPage() {
  const chart = useChartColors();
  const [logs, setLogs] = useState<WeightLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [range, setRange] = useState<TimeRange>("30");

  const [weight, setWeight] = useState<number>(0);
  const [bodyFat, setBodyFat] = useState<string>("");
  const [muscleMass, setMuscleMass] = useState<string>("");
  const [waist, setWaist] = useState<string>("");
  const [notes, setNotes] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [listError, setListError] = useState<string | null>(null);

  const [showWeight, setShowWeight] = useState(true);
  const [showFat, setShowFat] = useState(false);
  const [showMuscle, setShowMuscle] = useState(false);

  const fetchLogs = useCallback(async () => {
    const daysBack = Number(range);
    const since = new Date();
    since.setDate(since.getDate() - daysBack);

    const { data } = await supabase
      .from("weight_log")
      .select("*")
      .eq("user_id", uid())
      .gte("date", toLocalDateString(since))
      .order("date", { ascending: true });
    if (data) setLogs(data as WeightLog[]);
    setLoading(false);
  }, [range]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  // Opening the dialog on a day that already has an entry shows that entry, so
  // saving again edits it instead of blanking its other fields.
  const openDialog = (open: boolean) => {
    setDialogOpen(open);
    setFormError(null);
    if (!open) return;
    const today = logs.find((l) => l.date === todayString());
    setWeight(today?.weight_kg ?? 0);
    setBodyFat(today?.body_fat_percent != null ? String(today.body_fat_percent) : "");
    setMuscleMass(today?.muscle_mass_kg != null ? String(today.muscle_mass_kg) : "");
    setWaist(today?.waist_cm != null ? String(today.waist_cm) : "");
    setNotes(today?.notes ?? "");
  };

  const addEntry = async () => {
    if (weight <= 0 || saving) return;
    const checks: [string | number, keyof typeof LIMITS][] = [
      [weight, "weight"],
      [bodyFat, "bodyFat"],
      [muscleMass, "muscle"],
      [waist, "waist"],
    ];
    const bad = checks.find(([value, key]) => outOfRange(value, LIMITS[key]));
    if (bad) {
      const l = LIMITS[bad[1]];
      setFormError(`${l.label}: erlaubt sind ${l.min} bis ${l.max}`);
      return;
    }
    setFormError(null);
    setSaving(true);

    const fields = {
      weight_kg: weight,
      body_fat_percent: bodyFat ? Number(bodyFat) : null,
      muscle_mass_kg: muscleMass ? Number(muscleMass) : null,
      waist_cm: waist ? Number(waist) : null,
      notes: notes.trim() || null,
    };
    // One entry per day: a second weigh-in the same day replaces the first
    // instead of drawing two points on one date.
    const today = logs.find((l) => l.date === todayString());
    const { data, error } = today
      ? await supabase.from("weight_log").update(fields).eq("id", today.id).select().single()
      : await supabase
          .from("weight_log")
          .insert({ user_id: uid(), date: todayString(), ...fields })
          .select()
          .single();
    setSaving(false);
    if (error || !data) {
      setFormError("Speichern fehlgeschlagen. Verbindung prüfen.");
      return;
    }
    setLogs((prev) =>
      [...prev.filter((l) => l.id !== data.id), data as WeightLog].sort((a, b) =>
        a.date.localeCompare(b.date),
      ),
    );
    setDialogOpen(false);
    setWeight(0);
    setBodyFat("");
    setMuscleMass("");
    setWaist("");
    setNotes("");
  };

  const deleteEntry = async (entry: WeightLog) => {
    setListError(null);
    setLogs((prev) => prev.filter((l) => l.id !== entry.id));
    const { error } = await supabase.from("weight_log").delete().eq("id", entry.id);
    if (error) {
      setLogs((prev) => [...prev, entry].sort((a, b) => a.date.localeCompare(b.date)));
      setListError("Löschen fehlgeschlagen");
    }
  };

  const chartData = logs.map((l) => ({
    date: new Date(l.date).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" }),
    Gewicht: l.weight_kg,
    "Körperfett %": l.body_fat_percent,
    Muskelmasse: l.muscle_mass_kg,
  }));

  if (loading) {
    return (
      <div className="flex items-center justify-center p-8 text-muted-foreground">Laden...</div>
    );
  }

  return (
    <div className="space-y-4 p-4">
      <PageHeader
        className="-mx-4 -mt-4 pb-1"
        back="/sport"
        kicker="Sport"
        title="Gewicht"
        actions={
          <Dialog open={dialogOpen} onOpenChange={openDialog}>
            <DialogTrigger asChild>
              <GlassButton aria-label="Gewicht eintragen">
                <Plus className="h-[22px] w-[22px]" strokeWidth={2.2} aria-hidden />
              </GlassButton>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Gewicht eintragen</DialogTitle>
              </DialogHeader>
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label>Gewicht (kg) *</Label>
                  <Input
                    type="number"
                    step="0.1"
                    value={weight || ""}
                    onChange={(e) => setWeight(Number(e.target.value))}
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <Label className="text-xs">Körperfett %</Label>
                    <Input
                      type="number"
                      step="0.1"
                      value={bodyFat}
                      onChange={(e) => setBodyFat(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Muskelmasse kg</Label>
                    <Input
                      type="number"
                      step="0.1"
                      value={muscleMass}
                      onChange={(e) => setMuscleMass(e.target.value)}
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>Bauchumfang (cm)</Label>
                  <Input
                    type="number"
                    step="0.1"
                    value={waist}
                    onChange={(e) => setWaist(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Notizen</Label>
                  <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} />
                </div>
                {formError && (
                  <p role="alert" className="text-xs text-red-400">
                    {formError}
                  </p>
                )}
                <Button onClick={addEntry} className="w-full" disabled={weight <= 0 || saving}>
                  {saving ? "Speichert..." : "Speichern"}
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        }
      />

      {logs.length > 0 &&
        (() => {
          const last = logs[logs.length - 1];
          const change = last.weight_kg - logs[0].weight_kg;
          return (
            <div className="h-[236px]">
              <WidgetCard
                color="yellow"
                title="Gewicht"
                sub={new Date(`${last.date}T12:00:00`).toLocaleDateString("de-DE", {
                  day: "numeric",
                  month: "long",
                })}
                foot={
                  <>
                    <span>{logs.length === 1 ? "1 Eintrag" : `${logs.length} Einträge`}</span>
                    <span>
                      {signed(change)} kg / {range === "365" ? "1 J" : `${range} T`}
                    </span>
                  </>
                }
              >
                <div className="w-mid">
                  <Num
                    text={matrixNumber(last.weight_kg, 1)}
                    unit="kg"
                    dot={7}
                    label={`${matrixNumber(last.weight_kg, 1)} Kilogramm`}
                  />
                  <Trend values={logs.slice(-7).map((l) => l.weight_kg)} />
                </div>
              </WidgetCard>
            </div>
          );
        })()}

      {/* Time range */}
      <div className="flex gap-2">
        {(["7", "30", "90", "365"] as TimeRange[]).map((r) => (
          <Button
            key={r}
            variant={range === r ? "default" : "outline"}
            size="sm"
            onClick={() => setRange(r)}
          >
            {r === "365" ? "1J" : `${r}T`}
          </Button>
        ))}
      </div>

      {/* Toggle lines */}
      <div className="flex gap-2 text-xs">
        <button
          onClick={() => setShowWeight(!showWeight)}
          className={showWeight ? "font-semibold" : "text-muted-foreground"}
          style={showWeight ? { color: chart.marker } : undefined}
        >
          Gewicht
        </button>
        <button
          onClick={() => setShowFat(!showFat)}
          className={showFat ? "text-[#ff8a1f] font-semibold" : "text-muted-foreground"}
        >
          Körperfett
        </button>
        <button
          onClick={() => setShowMuscle(!showMuscle)}
          className={showMuscle ? "text-[#22c866] font-semibold" : "text-muted-foreground"}
        >
          Muskelmasse
        </button>
      </div>

      {/* Chart */}
      <Card>
        <CardContent className="p-2">
          {chartData.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              Keine Daten im gewählten Zeitraum
            </p>
          ) : (
            <ResponsiveContainer width="100%" height={250}>
              <LineChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke={chart.grid} />
                <XAxis
                  dataKey="date"
                  tick={{ fontSize: 10, fill: chart.axis }}
                  stroke={chart.axisLine}
                />
                <YAxis tick={{ fontSize: 10, fill: chart.axis }} stroke={chart.axisLine} />
                <Tooltip
                  contentStyle={{
                    background: chart.tooltip.background,
                    color: chart.tooltip.color,
                    border: "none",
                    borderRadius: 14,
                    boxShadow: chart.tooltip.shadow,
                  }}
                />
                <Legend />
                {showWeight && (
                  <Line
                    type="monotone"
                    dataKey="Gewicht"
                    stroke={chart.marker}
                    strokeWidth={2}
                    dot={false}
                  />
                )}
                {showFat && (
                  <Line
                    type="monotone"
                    dataKey="Körperfett %"
                    stroke="#ff8a1f"
                    strokeWidth={2}
                    dot={false}
                  />
                )}
                {showMuscle && (
                  <Line
                    type="monotone"
                    dataKey="Muskelmasse"
                    stroke="#22c866"
                    strokeWidth={2}
                    dot={false}
                  />
                )}
              </LineChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      {/* Latest entry */}
      {logs.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Letzter Eintrag</CardTitle>
          </CardHeader>
          <CardContent className="text-sm">
            {(() => {
              const last = logs[logs.length - 1];
              return (
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    Gewicht: <strong>{last.weight_kg} kg</strong>
                  </div>
                  {last.body_fat_percent && (
                    <div>
                      Körperfett: <strong>{last.body_fat_percent}%</strong>
                    </div>
                  )}
                  {last.muscle_mass_kg && (
                    <div>
                      Muskelmasse: <strong>{last.muscle_mass_kg} kg</strong>
                    </div>
                  )}
                  {last.waist_cm && (
                    <div>
                      Bauchumfang: <strong>{last.waist_cm} cm</strong>
                    </div>
                  )}
                </div>
              );
            })()}
          </CardContent>
        </Card>
      )}

      {logs.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs text-muted-foreground">Einträge · nach links wischen zum Löschen</p>
          {listError && (
            <p role="alert" className="text-xs text-red-400">
              {listError}
            </p>
          )}
          {[...logs]
            .reverse()
            .slice(0, 15)
            .map((l) => (
              <SwipeRow key={l.id} rounded="rounded-lg" onDelete={() => deleteEntry(l)}>
                <div className="flex items-center justify-between px-3 py-2.5 text-sm">
                  <span className="text-muted-foreground">
                    {new Date(`${l.date}T12:00:00`).toLocaleDateString("de-DE", {
                      day: "2-digit",
                      month: "2-digit",
                      year: "2-digit",
                    })}
                  </span>
                  <strong>{l.weight_kg} kg</strong>
                </div>
              </SwipeRow>
            ))}
        </div>
      )}
    </div>
  );
}
