import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertCircle } from "lucide-react";
import { PageHeader } from "@/components/glass/page-header";
import { Input } from "@/components/ui/input";
import { supabase } from "@/lib/supabase";
import { uid } from "@/lib/auth";

const label = "text-xs text-[var(--mute)]";
const sectionTitle =
  "px-1 pb-2 text-[13px] font-semibold tracking-[0.06em] text-[var(--mute)] uppercase";

/** Form behind "Profil bearbeiten": personal data and daily goals. */
export function ProfileEditPage() {
  const navigate = useNavigate();
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [heightCm, setHeightCm] = useState(0);
  const [birthDate, setBirthDate] = useState("");
  const [calorieGoal, setCalorieGoal] = useState(2500);
  // null = automatic (derived from calorie goal and body weight)
  const [proteinGoal, setProteinGoal] = useState<number | null>(null);
  const [carbsGoal, setCarbsGoal] = useState<number | null>(null);
  const [fatGoal, setFatGoal] = useState<number | null>(null);
  const [waterGoal, setWaterGoal] = useState(3000);

  useEffect(() => {
    supabase
      .from("user_profiles")
      .select("*")
      .eq("id", uid())
      .single()
      .then(({ data, error: loadError }) => {
        if (loadError) {
          setError("Profil konnte nicht geladen werden");
          return;
        }
        setName(data.name ?? "");
        setHeightCm(data.height_cm ?? 0);
        setBirthDate(data.birth_date ?? "");
        setCalorieGoal(data.calorie_goal);
        setProteinGoal(data.protein_goal);
        setCarbsGoal(data.carbs_goal);
        setFatGoal(data.fat_goal);
        setWaterGoal(data.water_goal_ml);
        setLoaded(true);
      });
  }, []);

  const save = async () => {
    setSaving(true);
    setError(null);
    const { error: saveError } = await supabase
      .from("user_profiles")
      .update({
        name: name.trim(),
        height_cm: heightCm || null,
        birth_date: birthDate || null,
        calorie_goal: calorieGoal,
        // 0 means the same as empty: let the formula decide.
        protein_goal: proteinGoal || null,
        carbs_goal: carbsGoal || null,
        fat_goal: fatGoal || null,
        water_goal_ml: waterGoal,
      })
      .eq("id", uid());
    setSaving(false);
    if (saveError) {
      setError(saveError.message);
      return;
    }
    navigate("/profil", { replace: true });
  };

  const numberOrNull = (v: string) => (v ? Number(v) : null);

  return (
    <div className="space-y-6 p-4 pb-32">
      <PageHeader className="-mx-4 -mt-4 pb-1" back="/profil" title="Profil bearbeiten" />

      <fieldset disabled={!loaded} className="space-y-6">
        <section>
          <p className={sectionTitle}>Persönlich</p>
          <div className="panel space-y-4">
            <div className="space-y-1">
              <label htmlFor="pe-name" className={label}>
                Name
              </label>
              <Input id="pe-name" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="pe-height" className={label}>
                  Größe (cm)
                </label>
                <Input
                  id="pe-height"
                  type="number"
                  inputMode="numeric"
                  value={heightCm || ""}
                  onChange={(e) => setHeightCm(Number(e.target.value))}
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="pe-birth" className={label}>
                  Geburtsdatum
                </label>
                {/* Native date picker yields ISO dates; free text in "TT.MM.JJJJ" was
                rejected by the DATE column and took the goal edits down with it. */}
                <Input
                  id="pe-birth"
                  type="date"
                  value={birthDate}
                  onChange={(e) => setBirthDate(e.target.value)}
                />
              </div>
            </div>
          </div>
        </section>

        <section>
          <p className={sectionTitle}>Tagesziele</p>
          <div className="panel space-y-4">
            <p className="text-xs text-[var(--mute)]">
              Kalorienziel ohne Sport eintragen: Kalorien aus Strava-Aktivitäten kommen am
              jeweiligen Tag automatisch dazu. Makros leer lassen = automatisch aus Kalorienziel und
              Körpergewicht. Richtwerte, keine medizinische Beratung (siehe Gesundheitshinweis).
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="pe-kcal" className={label}>
                  Kalorien (kcal)
                </label>
                <Input
                  id="pe-kcal"
                  type="number"
                  inputMode="numeric"
                  value={calorieGoal}
                  onChange={(e) => setCalorieGoal(Number(e.target.value))}
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="pe-protein" className={label}>
                  Protein (g)
                </label>
                <Input
                  id="pe-protein"
                  type="number"
                  inputMode="numeric"
                  value={proteinGoal ?? ""}
                  onChange={(e) => setProteinGoal(numberOrNull(e.target.value))}
                  placeholder="Auto"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="pe-carbs" className={label}>
                  Kohlenhydrate (g)
                </label>
                <Input
                  id="pe-carbs"
                  type="number"
                  inputMode="numeric"
                  value={carbsGoal ?? ""}
                  onChange={(e) => setCarbsGoal(numberOrNull(e.target.value))}
                  placeholder="Auto"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="pe-fat" className={label}>
                  Fett (g)
                </label>
                <Input
                  id="pe-fat"
                  type="number"
                  inputMode="numeric"
                  value={fatGoal ?? ""}
                  onChange={(e) => setFatGoal(numberOrNull(e.target.value))}
                  placeholder="Auto"
                />
              </div>
            </div>
            <div className="space-y-1">
              <label htmlFor="pe-water" className={label}>
                Wasser (ml)
              </label>
              <Input
                id="pe-water"
                type="number"
                inputMode="numeric"
                value={waterGoal}
                onChange={(e) => setWaterGoal(Number(e.target.value))}
              />
            </div>
          </div>
        </section>
      </fieldset>

      {error && (
        <p role="alert" className="flex items-center justify-center gap-1.5 text-xs text-red-500">
          <AlertCircle className="h-3.5 w-3.5" aria-hidden />
          {error}
        </p>
      )}

      <button
        type="button"
        onClick={save}
        disabled={saving || !loaded}
        className="flex h-[52px] w-full items-center justify-center rounded-full bg-cream text-[15px] font-semibold text-on-cream transition-transform active:scale-[0.98] disabled:opacity-50"
      >
        {saving ? "Speichern …" : "Speichern"}
      </button>
    </div>
  );
}
