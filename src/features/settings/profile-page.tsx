import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Pencil, Settings } from "lucide-react";
import { PageHeader } from "@/components/glass/page-header";
import { GlassButton } from "@/components/glass/glass-button";
import { supabase } from "@/lib/supabase";
import { uid, useAuth } from "@/lib/auth";
import { ageFrom } from "@/lib/utils";

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

function ProfileStat({ label, value, unit }: { label: string; value: string; unit: string }) {
  return (
    <div className="px-2">
      <dt className="text-[11px] font-semibold tracking-[0.06em] text-[var(--mute)] uppercase">
        {label}
      </dt>
      <dd className="mt-1 text-[22px] leading-none font-extrabold tabular-nums [font-stretch:112%]">
        {value}
        {value !== "–" && (
          <span className="ml-0.5 text-[12px] font-semibold text-[var(--mute)]">{unit}</span>
        )}
      </dd>
    </div>
  );
}

function GoalRow({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-3">
      <dt className="text-[15px]">
        {label}
        {hint && <span className="ml-1.5 text-[12px] text-[var(--mute)]">{hint}</span>}
      </dt>
      <dd className="text-[15px] font-semibold tabular-nums">{value}</dd>
    </div>
  );
}

/** The Profil tab: who you are and your goals. Editing lives behind
 *  "Profil bearbeiten", app settings behind the gear icon. */
export function ProfilePage() {
  const navigate = useNavigate();
  const { session } = useAuth();
  const [name, setName] = useState("");
  const [heightCm, setHeightCm] = useState(0);
  const [birthDate, setBirthDate] = useState("");
  const [calorieGoal, setCalorieGoal] = useState(2500);
  const [proteinGoal, setProteinGoal] = useState<number | null>(null);
  const [carbsGoal, setCarbsGoal] = useState<number | null>(null);
  const [fatGoal, setFatGoal] = useState<number | null>(null);
  const [waterGoal, setWaterGoal] = useState(3000);
  const [weightKg, setWeightKg] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  // Until the profile arrives (or when it fails) show dashes, never the
  // state defaults, so nobody mistakes 2.500 kcal for their real goal.
  const [loaded, setLoaded] = useState(false);
  const show = (v: string) => (loaded ? v : "–");
  const age = ageFrom(birthDate);

  useEffect(() => {
    supabase
      .from("user_profiles")
      .select("*")
      .eq("id", uid())
      .single()
      .then(({ data, error }) => {
        if (error) {
          setErrorMsg("Profil konnte nicht geladen werden");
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
    supabase
      .from("weight_log")
      .select("weight_kg")
      .eq("user_id", uid())
      .order("date", { ascending: false })
      .limit(1)
      .maybeSingle()
      .then(({ data, error }) => {
        if (error) {
          console.error("Weight load error:", error);
          setErrorMsg("Gewicht konnte nicht geladen werden");
          return;
        }
        setWeightKg(data?.weight_kg ?? null);
      });
  }, []);

  return (
    <div className="space-y-6 p-4 pb-32">
      <PageHeader
        className="-mx-4 -mt-4 pb-1"
        title="Profil"
        actions={
          <GlassButton
            aria-label="Einstellungen"
            className="w-11"
            onClick={() => navigate("/einstellungen")}
          >
            <Settings className="h-[20px] w-[20px]" strokeWidth={2} aria-hidden />
          </GlassButton>
        }
      />

      {errorMsg && (
        <p role="alert" className="text-center text-xs text-red-500">
          {errorMsg}
        </p>
      )}

      {/* Profile card: read-only, editing happens on its own page. */}
      <section className="panel flex flex-col items-center !px-5 !pt-7 !pb-5 text-center">
        <div
          aria-hidden
          className="flex h-[88px] w-[88px] items-center justify-center rounded-full bg-[var(--plate-blue)] text-[32px] font-black text-white [font-stretch:125%]"
        >
          {loaded ? initials(name) : ""}
        </div>
        <h2 className="mt-4 text-[26px] leading-tight font-black tracking-[-0.02em] break-words [font-stretch:125%]">
          {loaded ? name.trim() || "Ohne Namen" : "–"}
        </h2>
        <p className="mt-1 text-[13px] text-[var(--mute)]">{session?.user.email ?? "Demo"}</p>

        <dl className="mt-6 grid w-full grid-cols-3 divide-x divide-ink/10 border-t border-ink/10 pt-4">
          <ProfileStat label="Alter" value={age != null ? String(age) : "–"} unit="J" />
          <ProfileStat label="Größe" value={heightCm ? String(heightCm) : "–"} unit="cm" />
          <ProfileStat
            label="Gewicht"
            value={
              weightKg != null
                ? weightKg.toLocaleString("de-DE", { maximumFractionDigits: 1 })
                : "–"
            }
            unit="kg"
          />
        </dl>

        <button
          type="button"
          onClick={() => navigate("/profil/bearbeiten")}
          className="mt-5 flex h-[48px] w-full items-center justify-center gap-2 rounded-full bg-cream text-[15px] font-semibold text-on-cream transition-transform active:scale-[0.98]"
        >
          <Pencil className="h-4 w-4" aria-hidden />
          Profil bearbeiten
        </button>
      </section>

      {/* Daily goals, read-only */}
      <section>
        <p className="px-1 pb-2 text-[13px] font-semibold tracking-[0.06em] text-[var(--mute)] uppercase">
          Tagesziele
        </p>
        <dl className="panel divide-y divide-ink/[0.08] !py-1">
          <GoalRow
            label="Kalorien"
            value={show(`${calorieGoal.toLocaleString("de-DE")} kcal`)}
            hint="ohne Sport"
          />
          <GoalRow label="Protein" value={show(proteinGoal ? `${proteinGoal} g` : "Auto")} />
          <GoalRow label="Kohlenhydrate" value={show(carbsGoal ? `${carbsGoal} g` : "Auto")} />
          <GoalRow label="Fett" value={show(fatGoal ? `${fatGoal} g` : "Auto")} />
          <GoalRow
            label="Wasser"
            value={show(
              `${(waterGoal / 1000).toLocaleString("de-DE", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} L`,
            )}
          />
        </dl>
      </section>
    </div>
  );
}
