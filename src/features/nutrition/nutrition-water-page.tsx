import { useState, useEffect, useCallback, useRef } from "react";
import { getBurnedCalories } from "@/lib/strava-service";
import { PageHeader } from "@/components/glass/page-header";
import { GlassPanel } from "@/components/glass/glass-panel";
import { GlassButton } from "@/components/glass/glass-button";
import { Num, de } from "@/components/glass/num";
import { Ticks } from "@/components/glass/instruments";
import { WidgetCard } from "@/features/dashboard/widget-card";
import {
  Plus,
  Search,
  X,
  Droplets,
  Sunrise,
  Sun,
  Moon,
  Apple,
  Pill,
  Camera,
  MessageSquare,
  Star,
  Clock,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/lib/supabase";
import { uid } from "@/lib/auth";
import { hasConsent, saveConsent } from "@/lib/consent";
import { isNative } from "@/lib/platform";
import { NativeBarcodeScanner } from "./native-barcode-scanner";
import { todayString, toLocalDateString } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { calculateMacros } from "@/lib/macro-calc";
import {
  searchFoods,
  getFoodDetails,
  lookupBarcode,
  parseWithAI,
  addRecentFood,
  getRecentFoods,
} from "@/lib/food-service";
import type { FoodSearchResult, FoodProduct, AIFoodItem, RecentFood } from "@/lib/food-service";
import type { NutritionLog, MealType, WaterLog } from "@/types/database";
// Type-only: erased at compile time, so the library stays dynamically imported.
import type { Html5Qrcode } from "html5-qrcode";

function guessUnit(name: string): QuantityUnit {
  const lower = name.toLowerCase();
  const mlKeywords = [
    "milch",
    "milk",
    "saft",
    "juice",
    "wasser",
    "water",
    "drink",
    "cola",
    "limo",
    "bier",
    "beer",
    "wein",
    "wine",
    "öl",
    "oil",
    "sauce",
    "soße",
    "brühe",
    "smoothie",
    "shake",
    "joghurt",
    "yogurt",
    "sahne",
    "cream",
  ];
  const stueckKeywords = [
    "riegel",
    "bar",
    "keks",
    "cookie",
    "ei ",
    "eier",
    "egg",
    "banane",
    "banana",
    "apfel",
    "apple",
    "brötchen",
    "brot",
    "bread",
    "toast",
    "scheibe",
    "slice",
    "stück",
    "piece",
    "donut",
    "muffin",
    "croissant",
    "wrap",
    "pizza",
  ];
  if (mlKeywords.some((k) => lower.includes(k))) return "ml";
  if (stueckKeywords.some((k) => lower.includes(k))) return "stück";
  return "g";
}

type TabType = MealType | "water";
type QuantityUnit = "g" | "ml" | "stück";
type AddMode = "search" | "barcode" | "ai" | null;

// Micronutrients the food database can provide, keyed to the nutrition_log columns.
const ZERO_MICROS = {
  vitamin_a_mcg: 0,
  vitamin_c_mg: 0,
  vitamin_d_mcg: 0,
  calcium_mg: 0,
  iron_mg: 0,
  potassium_mg: 0,
  sodium_mg: 0,
};

const mealConfig: { type: MealType; label: string; icon: typeof Sunrise; pct: number }[] = [
  { type: "frühstück", label: "Frühstück", icon: Sunrise, pct: 0.25 },
  { type: "mittagessen", label: "Mittag", icon: Sun, pct: 0.35 },
  { type: "abendessen", label: "Abend", icon: Moon, pct: 0.3 },
  { type: "snack", label: "Snacks", icon: Apple, pct: 0.1 },
];

function RingProgress({
  value,
  max,
  size = 64,
  strokeWidth = 5,
  color,
  children,
}: {
  value: number;
  max: number;
  size?: number;
  strokeWidth?: number;
  color: string;
  children?: React.ReactNode;
}) {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const pct = Math.min(value / max, 1);
  const offset = circumference * (1 - pct);
  return (
    <div
      className="relative inline-flex items-center justify-center"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          className="text-ink/10"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
        />
      </svg>
      <div className="absolute flex flex-col items-center">{children}</div>
    </div>
  );
}

// Barcode Scanner Component
function WebBarcodeScanner({
  onScan,
  onClose,
}: {
  onScan: (code: string) => void;
  onClose: () => void;
}) {
  const scannerRef = useRef<HTMLDivElement>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  // onScan is handed in fresh on every parent render; keep it in a ref so the
  // camera is not torn down and restarted each time the parent re-renders.
  const onScanRef = useRef(onScan);
  useEffect(() => {
    onScanRef.current = onScan;
  }, [onScan]);

  useEffect(() => {
    let mounted = true;
    let scanned = false;
    let scanner: Html5Qrcode | null = null;
    (async () => {
      const { Html5Qrcode } = await import("html5-qrcode");
      if (!mounted || !scannerRef.current) return;
      scanner = new Html5Qrcode("barcode-reader");
      try {
        await scanner.start(
          { facingMode: "environment" },
          { fps: 10, qrbox: { width: 250, height: 150 } },
          (decodedText) => {
            // At 10 fps the callback can fire again before stop() lands.
            if (scanned) return;
            scanned = true;
            scanner?.stop().catch(() => {});
            onScanRef.current(decodedText);
          },
          () => {},
        );
        // Closed while the camera was still starting: stop it now, otherwise
        // it keeps running with no component left to stop it.
        if (!mounted) scanner.stop().catch(() => {});
      } catch {
        if (mounted)
          setCameraError("Kamera nicht verfügbar. Zugriff in den Einstellungen erlauben.");
      }
    })();
    return () => {
      mounted = false;
      if (scanner?.isScanning) scanner.stop().catch(() => {});
    };
  }, []);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium">Barcode scannen</p>
        <button onClick={onClose} aria-label="Scanner schließen">
          <X className="h-4 w-4 text-neutral-500" />
        </button>
      </div>
      <div ref={scannerRef} id="barcode-reader" className="overflow-hidden rounded-xl" />
      <p
        role={cameraError ? "alert" : undefined}
        className={`text-center text-xs ${cameraError ? "text-red-400" : "text-neutral-500"}`}
      >
        {cameraError ?? "Halte den Barcode vor die Kamera"}
      </p>
    </div>
  );
}

// The app shell uses the native scanner; the browser keeps the web camera.
function BarcodeScanner(props: { onScan: (code: string) => void; onClose: () => void }) {
  return isNative ? <NativeBarcodeScanner {...props} /> : <WebBarcodeScanner {...props} />;
}

// AI Freitext Component
function AIFreitext({
  onResults,
  onClose,
}: {
  onResults: (items: AIFoodItem[]) => void;
  onClose: () => void;
}) {
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  // The text leaves for a third party (Anthropic), so the first use needs a
  // clear yes. It is stored per account with version and time, and the edge
  // function refuses AI calls without it.
  const [consented, setConsented] = useState<boolean | null>(null);
  useEffect(() => {
    hasConsent("ai_processing")
      .then(setConsented)
      .catch(() => setConsented(false));
  }, []);
  const giveConsent = async () => {
    try {
      await saveConsent("ai_processing");
      setConsented(true);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const submit = async () => {
    if (consented !== true || !text.trim()) return;
    setLoading(true);
    setError("");
    try {
      const items = await parseWithAI(text);
      onResults(items);
    } catch (err) {
      setError((err as Error).message);
    }
    setLoading(false);
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium">AI Freitext</p>
        <button onClick={onClose}>
          <X className="h-4 w-4 text-neutral-500" />
        </button>
      </div>
      {consented === false && (
        <div className="space-y-2 rounded-xl bg-neutral-800 p-3 text-xs text-neutral-300">
          <p>
            Dein Text kann Angaben zu Ernährung und Gesundheit enthalten. Zur Schätzung wird er an
            Anthropic (USA) gesendet. Gib keine Namen oder Angaben über andere ein. Die Ergebnisse
            sind Schätzungen. Widerruf jederzeit in den Einstellungen.{" "}
            <a
              href={`${import.meta.env.BASE_URL}datenschutz`}
              target="_blank"
              className="underline"
            >
              Datenschutz
            </a>
          </p>
          <button onClick={() => void giveConsent()} className="font-semibold text-ink underline">
            Ich willige ein, KI nutzen
          </button>
        </div>
      )}
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder='z.B. "großer Teller Reis mit Hähnchen und Brokkoli"'
        className="w-full rounded-xl bg-neutral-800 p-3 text-sm text-ink placeholder:text-neutral-500 outline-none resize-none"
        rows={3}
      />
      {error && <p className="text-xs text-red-500">{error}</p>}
      <button
        onClick={submit}
        disabled={consented !== true || !text.trim() || loading}
        className="w-full rounded-xl bg-cream py-2.5 text-sm font-semibold text-on-cream disabled:opacity-30 active:scale-[0.98]"
      >
        {loading ? "Analysiere..." : "Analysieren"}
      </button>
    </div>
  );
}

// Date helper — shift by N days from a YYYY-MM-DD string
function shiftDate(dateStr: string, days: number): string {
  const d = new Date(dateStr + "T12:00:00");
  d.setDate(d.getDate() + days);
  return toLocalDateString(d);
}

function formatDateLabel(dateStr: string): string {
  const today = todayString();
  if (dateStr === today) return "Heute";
  if (dateStr === shiftDate(today, -1)) return "Gestern";
  if (dateStr === shiftDate(today, 1)) return "Morgen";
  const d = new Date(dateStr + "T12:00:00");
  return d.toLocaleDateString("de-DE", { weekday: "short", day: "numeric", month: "short" });
}

export function NutritionWaterPage() {
  const navigate = useNavigate();
  const [selectedDate, setSelectedDate] = useState(todayString());
  const [logs, setLogs] = useState<NutritionLog[]>([]);
  const [waterLogs, setWaterLogs] = useState<WaterLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<TabType>("frühstück");
  const [showAddForm, setShowAddForm] = useState(false);
  const [addMode, setAddMode] = useState<AddMode>(null);
  const isToday = selectedDate === todayString();

  // Search state
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<FoodSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  // Monotonic ids: only the newest search / day load may write state, so a
  // slow earlier response cannot overwrite a newer one.
  const searchSeq = useRef(0);
  const loadSeq = useRef(0);

  // Short-lived message for failed writes and lookups.
  const [notice, setNotice] = useState<string | null>(null);
  const noticeTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const showNotice = (msg: string) => {
    setNotice(msg);
    clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(null), 4000);
  };
  const [saving, setSaving] = useState(false);

  // AI results state
  const [aiResults, setAiResults] = useState<AIFoodItem[]>([]);

  // Food entry form state
  const [foodName, setFoodName] = useState("");
  const [quantity, setQuantity] = useState(100);
  const [quantityUnit, setQuantityUnit] = useState<QuantityUnit>("g");
  const [baseCal, setBaseCal] = useState(0);
  const [baseProt, setBaseProt] = useState(0);
  const [baseCarbs, setBaseCarbs] = useState(0);
  const [baseFat, setBaseFat] = useState(0);
  const [baseFiber, setBaseFiber] = useState(0);
  // Micronutrients per 100 g (0 where the food database has no value).
  const [baseMicros, setBaseMicros] = useState(ZERO_MICROS);
  const [barcode, setBarcode] = useState<string | null>(null);
  const [foodSource, setFoodSource] = useState<"barcode" | "search" | "ai" | "custom">("search");
  // Base values are per 100 g, so pieces need a weight to be convertible.
  const [pieceWeight, setPieceWeight] = useState(100);

  // Grams actually eaten; every nutrient scales from its per-100 g base by this.
  const grams = quantityUnit === "stück" ? quantity * pieceWeight : quantity;
  const factor = grams / 100;
  const liveCal = Math.round(baseCal * factor);
  const liveProt = Math.round(baseProt * factor * 10) / 10;
  const liveCarbs = Math.round(baseCarbs * factor * 10) / 10;
  const liveFat = Math.round(baseFat * factor * 10) / 10;
  const liveFiber = Math.round(baseFiber * factor * 10) / 10;
  // Scale each micro by quantity, rounded to 1 decimal.
  const scaleMicros = () =>
    Object.fromEntries(
      Object.entries(baseMicros).map(([k, v]) => [k, Math.round(v * factor * 10) / 10]),
    ) as typeof ZERO_MICROS;

  // Goals
  const [calorieGoal, setCalorieGoal] = useState(2500);
  const [burned, setBurned] = useState(0);
  const [waterGoalMl, setWaterGoalMl] = useState(3000);
  const [bodyWeight, setBodyWeight] = useState(80);
  const [macroGoals, setMacroGoals] = useState<{
    protein: number | null;
    carbs: number | null;
    fat: number | null;
  }>({ protein: null, carbs: null, fat: null });

  const fetchData = useCallback(async () => {
    const seq = ++loadSeq.current;
    // Never show the previous day's entries under the new date, not even
    // briefly and not when this load fails.
    setLogs([]);
    setWaterLogs([]);
    setBurned(0);
    // All five in one round trip; the weight used to wait for the others.
    const [nRes, wRes, profileRes, burnedRes, { data: wt }] = await Promise.all([
      supabase
        .from("nutrition_log")
        .select("*")
        .eq("user_id", uid())
        .eq("date", selectedDate)
        .order("created_at"),
      supabase
        .from("water_log")
        .select("*")
        .eq("user_id", uid())
        .eq("date", selectedDate)
        .order("logged_at"),
      supabase
        .from("user_profiles")
        .select("calorie_goal, water_goal_ml, protein_goal, carbs_goal, fat_goal")
        .eq("id", uid())
        .single(),
      getBurnedCalories(selectedDate).then(
        (kcal) => ({ kcal, failed: false }),
        (err: unknown) => {
          console.error(err);
          return { kcal: 0, failed: true };
        },
      ),
      supabase
        .from("weight_log")
        .select("weight_kg")
        .eq("user_id", uid())
        .order("date", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);
    // The user switched day again while this load was in flight.
    if (seq !== loadSeq.current) return;

    if (nRes.error || wRes.error) showNotice("Daten konnten nicht geladen werden");
    else if (burnedRes.failed) showNotice("Sport-Kalorien konnten nicht geladen werden");
    setBurned(burnedRes.kcal);
    if (nRes.data) setLogs(nRes.data as NutritionLog[]);
    if (wRes.data) setWaterLogs(wRes.data as WaterLog[]);
    if (profileRes.data) {
      const p = profileRes.data;
      setCalorieGoal(p.calorie_goal ?? 2500);
      setWaterGoalMl(p.water_goal_ml ?? 3000);
      // Goals set in Einstellungen win; empty ones fall back to the formula.
      const set = (v: number | null) => (v && v > 0 ? v : null);
      setMacroGoals({
        protein: set(p.protein_goal),
        carbs: set(p.carbs_goal),
        fat: set(p.fat_goal),
      });
    }
    if (wt) setBodyWeight(wt.weight_kg);
    setLoading(false);
  }, [selectedDate]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Activity calories raise the day's goal; protein stays tied to body
  // weight, the extra lands in carbs and fat.
  const formulaGoals = calculateMacros(calorieGoal + burned, bodyWeight);
  const goals = {
    calories: formulaGoals.calories,
    protein: macroGoals.protein ?? formulaGoals.protein,
    carbs: macroGoals.carbs ?? formulaGoals.carbs,
    fat: macroGoals.fat ?? formulaGoals.fat,
  };

  // A pending debounce or in-flight response must not refill the result list
  // after the user already picked an item or closed the form.
  const cancelPendingSearch = () => {
    clearTimeout(debounceRef.current);
    searchSeq.current++;
    setSearching(false);
  };

  // Open Food Facts search plus the user's own saved foods
  const handleSearchChange = (value: string) => {
    setSearchQuery(value);
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(async () => {
      const seq = ++searchSeq.current;
      if (value.length < 2) {
        setSearchResults([]);
        setSearching(false);
        return;
      }
      setSearching(true);
      const [productRes, customRes] = await Promise.allSettled([
        searchFoods(value),
        supabase
          .from("custom_foods")
          .select("*")
          .eq("user_id", uid())
          .ilike("name", `%${value}%`)
          .limit(5)
          .then(({ data }) => data ?? []),
      ]);
      if (seq !== searchSeq.current) return;

      const customResults: FoodSearchResult[] =
        customRes.status === "fulfilled"
          ? (customRes.value as { name: string }[]).map((f, i) => ({
              id: `custom_${i}`,
              name: `★ ${f.name}`,
              brand: "Eigene",
              description: "",
            }))
          : [];
      if (productRes.status === "rejected")
        showNotice("Lebensmittel-Suche gerade nicht erreichbar");
      setSearchResults([
        ...customResults,
        ...(productRes.status === "fulfilled" ? productRes.value.results : []),
      ]);
      setSearching(false);
    }, 350);
  };

  const selectSearchResult = async (result: FoodSearchResult) => {
    cancelPendingSearch();
    // Custom food
    if (result.id.startsWith("custom_")) {
      const name = result.name.replace(/^★\s*/, "");
      const { data } = await supabase
        .from("custom_foods")
        .select("*")
        .eq("user_id", uid())
        .eq("name", name)
        .single();
      if (data) {
        setFoodName(data.name);
        setBaseCal(data.calories_100);
        setBaseProt(data.protein_100);
        setBaseCarbs(data.carbs_100);
        setBaseFat(data.fat_100);
        setBaseFiber(0);
        setBaseMicros(ZERO_MICROS);
        setFoodSource("custom");
        const unit = guessUnit(data.name);
        setQuantityUnit(unit);
        setQuantity(unit === "stück" ? 1 : 100);
      }
      setSearchQuery("");
      setSearchResults([]);
      return;
    }

    // Database product — fetch full nutrient details
    try {
      const food = await getFoodDetails(result.id);
      if (!food) {
        showNotice("Für dieses Produkt fehlen Nährwerte");
        return;
      }
      applyProduct(food, "search");
    } catch (err) {
      showNotice((err as Error).message);
      return;
    }
    setSearchQuery("");
    setSearchResults([]);
  };

  const applyProduct = (food: FoodProduct, source: "barcode" | "search") => {
    setFoodName(food.brand ? `${food.name} (${food.brand})` : food.name);
    setFoodSource(source);

    // Use first serving with metric data, or fall back to first serving
    const serving = food.servings.find((s) => s.metricAmount > 0) ?? food.servings[0];
    if (serving) {
      // Normalize to per 100g/ml
      const metricAmount = serving.metricAmount || 100;
      const normFactor = 100 / metricAmount;
      setBaseCal(Math.round(serving.calories * normFactor));
      setBaseProt(Math.round(serving.protein * normFactor * 10) / 10);
      setBaseCarbs(Math.round(serving.carbs * normFactor * 10) / 10);
      setBaseFat(Math.round(serving.fat * normFactor * 10) / 10);
      setBaseFiber(Math.round(serving.fiber * normFactor * 10) / 10);
      const r1 = (n: number) => Math.round(n * normFactor * 10) / 10;
      setBaseMicros({
        vitamin_a_mcg: r1(serving.vitaminA),
        vitamin_c_mg: r1(serving.vitaminC),
        vitamin_d_mcg: r1(serving.vitaminD),
        calcium_mg: r1(serving.calcium),
        iron_mg: r1(serving.iron),
        potassium_mg: r1(serving.potassium),
        sodium_mg: r1(serving.sodium),
      });
      setQuantityUnit(serving.metricUnit === "ml" ? "ml" : "g");
      setQuantity(Math.round(metricAmount));
    }
  };

  // Barcode scan handler
  const handleBarcodeScan = async (code: string) => {
    setAddMode("search");
    try {
      const product = await lookupBarcode(code);
      if (product) {
        applyProduct(product, "barcode");
        setBarcode(code);
      } else {
        showNotice("Barcode nicht gefunden. Produkt per Name suchen.");
      }
    } catch (err) {
      showNotice((err as Error).message);
    }
  };

  // AI results handler
  const handleAIResults = (items: AIFoodItem[]) => {
    setAiResults(items);
  };

  const addAIItem = (item: AIFoodItem) => {
    setFoodName(item.name);
    setBaseCal(Math.round((item.calories / item.amount_g) * 100));
    setBaseProt(Math.round((item.protein_g / item.amount_g) * 100 * 10) / 10);
    setBaseCarbs(Math.round((item.carbs_g / item.amount_g) * 100 * 10) / 10);
    setBaseFat(Math.round((item.fat_g / item.amount_g) * 100 * 10) / 10);
    setBaseFiber(0);
    setBaseMicros(ZERO_MICROS);
    setQuantity(item.amount_g);
    setQuantityUnit("g");
    setFoodSource("ai");
    setAiResults([]);
    setAddMode("search");
  };

  // Select recent food
  const selectRecent = (recent: RecentFood) => {
    setFoodName(recent.name);
    setBaseCal(recent.calories_100);
    setBaseProt(recent.protein_100);
    setBaseCarbs(recent.carbs_100);
    setBaseFat(recent.fat_100);
    setBaseFiber(recent.fiber_100 ?? 0);
    setBaseMicros({ ...ZERO_MICROS, ...recent.micros_100 });
    setFoodSource(recent.source);
    setQuantityUnit(recent.unit ?? "g");
    setQuantity(100);
    setAddMode("search");
  };

  const addEntry = async () => {
    if (!foodName.trim() || activeTab === "water" || saving) return;
    // Lock against double taps on slow connections, which created duplicates.
    setSaving(true);
    const { data, error } = await supabase
      .from("nutrition_log")
      .insert({
        user_id: uid(),
        date: selectedDate,
        meal_type: activeTab as MealType,
        food_name: foodName.trim(),
        barcode,
        calories: liveCal,
        protein_g: liveProt,
        carbs_g: liveCarbs,
        fat_g: liveFat,
        fiber_g: liveFiber,
        quantity_g: Math.round(grams),
        ...scaleMicros(),
      })
      .select()
      .single();
    setSaving(false);
    if (error || !data) {
      showNotice("Speichern fehlgeschlagen. Verbindung prüfen.");
      return;
    }
    setLogs((prev) => [...prev, data as NutritionLog]);
    addRecentFood({
      name: foodName.trim().replace(/^★\s*/, ""),
      calories_100: baseCal,
      protein_100: baseProt,
      carbs_100: baseCarbs,
      fat_100: baseFat,
      fiber_100: baseFiber,
      micros_100: baseMicros,
      unit: quantityUnit === "ml" ? "ml" : "g",
      source: foodSource,
    });
    resetForm();
  };

  const saveCustomFood = async () => {
    if (!foodName.trim() || baseCal === 0) return;
    const { error } = await supabase.from("custom_foods").upsert(
      {
        user_id: uid(),
        name: foodName.trim().replace(/^★\s*/, ""),
        calories_100: baseCal,
        protein_100: baseProt,
        carbs_100: baseCarbs,
        fat_100: baseFat,
      },
      { onConflict: "user_id,name" },
    );
    showNotice(error ? "Speichern fehlgeschlagen" : "Als eigenes Lebensmittel gespeichert");
  };

  const resetForm = () => {
    cancelPendingSearch();
    setFoodName("");
    setBarcode(null);
    setBaseCal(0);
    setBaseProt(0);
    setBaseCarbs(0);
    setBaseFat(0);
    setBaseFiber(0);
    setBaseMicros(ZERO_MICROS);
    setQuantity(100);
    setQuantityUnit("g");
    setPieceWeight(100);
    setShowAddForm(false);
    setAddMode(null);
    setSearchQuery("");
    setSearchResults([]);
    setAiResults([]);
    setFoodSource("search");
  };

  // Optimistic removal, restored if the server rejects it, so an offline
  // delete no longer looks done and then reappears on the next visit.
  const deleteEntry = async (id: string) => {
    const removed = logs.find((l) => l.id === id);
    setLogs((prev) => prev.filter((l) => l.id !== id));
    const { error } = await supabase.from("nutrition_log").delete().eq("id", id);
    if (error && removed) {
      // Put back only this entry, so a parallel successful delete stays gone.
      setLogs((prev) =>
        [...prev, removed].sort((a, b) => a.created_at.localeCompare(b.created_at)),
      );
      showNotice("Löschen fehlgeschlagen");
    }
  };

  const addWater = async (amount: number) => {
    const { data, error } = await supabase
      .from("water_log")
      .insert({ user_id: uid(), date: selectedDate, amount_ml: amount })
      .select()
      .single();
    if (error || !data) {
      showNotice("Wasser konnte nicht gespeichert werden");
      return;
    }
    setWaterLogs((prev) => [...prev, data as WaterLog]);
  };

  const deleteWater = async (id: string) => {
    const removed = waterLogs.find((w) => w.id === id);
    setWaterLogs((prev) => prev.filter((w) => w.id !== id));
    const { error } = await supabase.from("water_log").delete().eq("id", id);
    if (error && removed) {
      setWaterLogs((prev) =>
        [...prev, removed].sort((a, b) => a.logged_at.localeCompare(b.logged_at)),
      );
      showNotice("Löschen fehlgeschlagen");
    }
  };

  const totals = logs.reduce(
    (acc, l) => ({
      calories: acc.calories + l.calories,
      protein: acc.protein + l.protein_g,
      carbs: acc.carbs + l.carbs_g,
      fat: acc.fat + l.fat_g,
    }),
    { calories: 0, protein: 0, carbs: 0, fat: 0 },
  );
  const waterTotalMl = waterLogs.reduce((s, w) => s + w.amount_ml, 0);
  const mealTotals = (mt: MealType) =>
    logs.filter((l) => l.meal_type === mt).reduce((a, l) => a + l.calories, 0);

  if (loading)
    return (
      <div className="flex min-h-screen items-center justify-center text-neutral-500">Laden...</div>
    );

  const remaining = goals.calories - totals.calories;

  return (
    <div className="space-y-4 p-4 pb-32">
      {notice && (
        <p
          role="status"
          className="fixed inset-x-4 top-[calc(env(safe-area-inset-top,0px)+12px)] z-50 glass-sheet rounded-2xl px-4 py-3 text-center text-sm text-ink shadow-lg"
        >
          {notice}
        </p>
      )}
      <PageHeader
        className="-mx-4 -mt-4 pb-1"
        kicker="Essen & Trinken"
        title="Ernährung"
        actions={
          <GlassButton
            aria-label="Mikronährstoffe"
            onClick={() => navigate(`/ernaehrung/mikro?date=${selectedDate}`)}
          >
            <Pill className="h-5 w-5" aria-hidden />
          </GlassButton>
        }
      />

      {/* Day stepper */}
      <div className="flex items-center justify-between rounded-full bg-ink/[0.06] p-1 shadow-[inset_0_0_0_0.75px_var(--color-border)]">
        <button
          type="button"
          aria-label="Vorheriger Tag"
          className="grid h-11 w-11 place-items-center rounded-full active:bg-ink/10"
          onClick={() => setSelectedDate(shiftDate(selectedDate, -1))}
        >
          <ChevronLeft className="h-5 w-5" aria-hidden />
        </button>
        <button
          type="button"
          className="h-11 flex-1 text-[15px] font-semibold"
          onClick={() => setSelectedDate(todayString())}
        >
          {formatDateLabel(selectedDate)}
        </button>
        <button
          type="button"
          aria-label="Nächster Tag"
          disabled={isToday}
          className="grid h-11 w-11 place-items-center rounded-full active:bg-ink/10 disabled:opacity-30"
          onClick={() => setSelectedDate(shiftDate(selectedDate, 1))}
        >
          <ChevronRight className="h-5 w-5" aria-hidden />
        </button>
      </div>

      {/* Hero: the home calorie widget at full size, for the selected day */}
      <div className="h-[248px]">
        <WidgetCard
          color="red"
          title="Kalorien"
          sub={
            burned > 0
              ? `${formatDateLabel(selectedDate)} · +${de(burned)} Sport`
              : formatDateLabel(selectedDate)
          }
          foot={
            <>
              <span>{remaining >= 0 ? `${de(remaining)} übrig` : `${de(-remaining)} drüber`}</span>
              <span>
                Wasser {(waterTotalMl / 1000).toLocaleString("de-DE", { maximumFractionDigits: 1 })}{" "}
                L
              </span>
            </>
          }
        >
          <div className="w-mid">
            <Num
              text={String(Math.round(totals.calories))}
              unit="kcal"
              dot={7}
              label={`${de(Math.round(totals.calories))} kcal`}
            />
            <div className="w-scale" aria-label={`Ziel ${de(goals.calories)} kcal`}>
              <span>0</span>
              <Ticks value={goals.calories > 0 ? totals.calories / goals.calories : 0} />
              <span>{de(goals.calories)}</span>
            </div>
          </div>
        </WidgetCard>
      </div>

      <GlassPanel>
        <div className="grid grid-cols-3 gap-3">
          <MacroCard
            label="Kohlenhydrate"
            current={totals.carbs}
            goal={goals.carbs}
            color="var(--plate-yellow)"
          />
          <MacroCard
            label="Protein"
            current={totals.protein}
            goal={goals.protein}
            color="var(--plate-green)"
          />
          <MacroCard label="Fett" current={totals.fat} goal={goals.fat} color="var(--plate-red)" />
        </div>
      </GlassPanel>

      {/* Meal + Water tabs — pill style */}
      <div className="flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none]">
        {mealConfig.map((meal) => {
          const mealCal = mealTotals(meal.type);
          const isActive = activeTab === meal.type;
          return (
            <button
              key={meal.type}
              onClick={() => {
                setActiveTab(meal.type);
                setShowAddForm(false);
                resetForm();
              }}
              className={`flex h-10 shrink-0 items-center gap-1.5 rounded-full! px-4 text-[13px] font-semibold transition-all ${
                isActive ? "bg-cream text-on-cream" : "surface text-ink/70"
              }`}
            >
              <meal.icon className="h-3.5 w-3.5" strokeWidth={1.5} />
              {meal.label}
              {mealCal > 0 && <span className="text-[10px] opacity-60">{mealCal}</span>}
            </button>
          );
        })}
        <button
          onClick={() => {
            setActiveTab("water");
            setShowAddForm(false);
            resetForm();
          }}
          className={`flex h-10 shrink-0 items-center gap-1.5 rounded-full! px-4 text-[13px] font-semibold transition-all ${
            activeTab === "water" ? "bg-[var(--plate-blue)] text-white" : "surface text-ink/70"
          }`}
        >
          <Droplets className="h-3.5 w-3.5" strokeWidth={1.5} />
          Wasser
        </button>
      </div>

      {activeTab === "water" ? (
        <div className="space-y-3">
          <div className="flex flex-col items-center gap-4 surface p-6">
            <RingProgress
              value={waterTotalMl}
              max={waterGoalMl}
              size={110}
              strokeWidth={8}
              color="var(--plate-blue)"
            >
              <Droplets className="h-5 w-5 text-blue-400" />
              <span className="text-lg font-bold">{waterTotalMl}ml</span>
              <span className="text-[10px] text-neutral-500">von {waterGoalMl}ml</span>
            </RingProgress>
            <div className="flex gap-2">
              {[250, 500, 750].map((ml) => (
                <button
                  key={ml}
                  onClick={() => addWater(ml)}
                  className="rounded-xl bg-neutral-800 px-4 py-2 text-sm font-medium transition-all active:scale-95"
                >
                  +{ml}ml
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-1.5">
            {waterLogs.map((log) => (
              <div key={log.id} className="flex items-center justify-between surface p-3 text-sm">
                <span>{log.amount_ml} ml</span>
                <div className="flex items-center gap-3">
                  <span className="text-xs text-neutral-500">
                    {new Date(log.logged_at).toLocaleTimeString("de-DE", {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                  <button
                    onClick={() => deleteWater(log.id)}
                    className="text-neutral-600 active:text-red-500"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {/* Essensprotokoll header */}
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-neutral-400">Essensprotokoll</h2>
            <span className="text-xs text-neutral-600">
              {(() => {
                const m = mealConfig.find((m) => m.type === activeTab)!;
                const cal = mealTotals(m.type);
                const goal = Math.round(goals.calories * m.pct);
                const r = goal - cal;
                return r > 0 ? `${r} kcal übrig` : `${Math.abs(r)} drüber`;
              })()}
            </span>
          </div>

          {/* Food entries with macro badges */}
          {logs
            .filter((l) => l.meal_type === activeTab)
            .map((item) => (
              <div key={item.id} className="flex items-center gap-3 surface p-3.5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-neutral-800">
                  <Apple className="h-5 w-5 text-neutral-500" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">{item.food_name}</p>
                  <div className="mt-1 flex items-center gap-1.5 flex-wrap">
                    <span className="text-xs text-neutral-500">{item.quantity_g}g</span>
                    <span className="text-xs font-semibold text-orange-400">
                      {item.calories} kcal
                    </span>
                    <span className="rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-400">
                      K {item.carbs_g}g
                    </span>
                    <span className="rounded-full bg-green-500/15 px-1.5 py-0.5 text-[10px] font-medium text-green-400">
                      P {item.protein_g}g
                    </span>
                    <span className="rounded-full bg-red-500/15 px-1.5 py-0.5 text-[10px] font-medium text-red-400">
                      F {item.fat_g}g
                    </span>
                  </div>
                </div>
                <button
                  onClick={() => deleteEntry(item.id)}
                  className="shrink-0 text-neutral-600 active:text-red-500"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ))}

          {/* Add food section */}
          {showAddForm ? (
            <div className="surface p-4 space-y-3">
              {/* Mode selector: Search / Barcode / AI */}
              {!addMode && !foodName && (
                <>
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-medium">Essen hinzufügen</p>
                    <button onClick={resetForm}>
                      <X className="h-4 w-4 text-neutral-500" />
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      onClick={() => setAddMode("search")}
                      className="flex flex-col items-center gap-2 rounded-xl bg-neutral-800 p-4 transition-all active:scale-95"
                    >
                      <Search className="h-6 w-6 text-blue-400" />
                      <span className="text-xs font-medium">Suche</span>
                    </button>
                    <button
                      onClick={() => setAddMode("barcode")}
                      className="flex flex-col items-center gap-2 rounded-xl bg-neutral-800 p-4 transition-all active:scale-95"
                    >
                      <Camera className="h-6 w-6 text-green-400" />
                      <span className="text-xs font-medium">Barcode</span>
                    </button>
                    <button
                      onClick={() => setAddMode("ai")}
                      className="flex flex-col items-center gap-2 rounded-xl bg-neutral-800 p-4 transition-all active:scale-95"
                    >
                      <MessageSquare className="h-6 w-6 text-purple-400" />
                      <span className="text-xs font-medium">AI Text</span>
                    </button>
                  </div>

                  {/* Recent foods */}
                  {(() => {
                    const recents = getRecentFoods();
                    if (recents.length === 0) return null;
                    return (
                      <div>
                        <p className="mb-2 flex items-center gap-1 text-xs text-neutral-500">
                          <Clock className="h-3 w-3" /> Zuletzt verwendet
                        </p>
                        <div className="space-y-1">
                          {recents.slice(0, 5).map((r, i) => (
                            <button
                              key={i}
                              onClick={() => selectRecent(r)}
                              className="flex w-full items-center justify-between rounded-lg bg-neutral-800/50 px-3 py-2 text-left transition-all active:scale-[0.98]"
                            >
                              <span className="text-sm">{r.name}</span>
                              <span className="text-xs text-neutral-500">
                                {r.calories_100} kcal/100g
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })()}
                </>
              )}

              {/* Barcode scanner */}
              {addMode === "barcode" && !foodName && (
                <BarcodeScanner onScan={handleBarcodeScan} onClose={() => setAddMode(null)} />
              )}

              {/* AI freitext */}
              {addMode === "ai" && !foodName && aiResults.length === 0 && (
                <AIFreitext onResults={handleAIResults} onClose={() => setAddMode(null)} />
              )}

              {/* AI results list */}
              {aiResults.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium">AI-Ergebnisse</p>
                      <p className="text-[11px] text-neutral-500">
                        Schätzung der KI, bitte prüfen.
                      </p>
                    </div>
                    <button
                      onClick={() => {
                        setAiResults([]);
                        setAddMode(null);
                      }}
                    >
                      <X className="h-4 w-4 text-neutral-500" />
                    </button>
                  </div>
                  {aiResults.map((item, i) => (
                    <button
                      key={i}
                      onClick={() => addAIItem(item)}
                      className="flex w-full items-center justify-between rounded-xl bg-neutral-800 p-3 text-left transition-all active:scale-[0.98]"
                    >
                      <div>
                        <p className="text-sm font-medium">{item.name}</p>
                        <p className="text-xs text-neutral-500">
                          {item.amount_g}g · {item.calories} kcal
                        </p>
                      </div>
                      <div className="text-right text-xs text-neutral-500">
                        <p>P{item.protein_g}g</p>
                        <p>
                          K{item.carbs_g}g · F{item.fat_g}g
                        </p>
                      </div>
                    </button>
                  ))}
                  <p className="text-center text-[10px] text-neutral-600">
                    Tippe ein Lebensmittel an um es hinzuzufügen
                  </p>
                </div>
              )}

              {/* Search mode */}
              {addMode === "search" && !foodName && (
                <>
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-medium">Suche</p>
                    <button onClick={() => setAddMode(null)}>
                      <X className="h-4 w-4 text-neutral-500" />
                    </button>
                  </div>
                  <div className="relative">
                    <Search className="absolute left-3 top-3 h-4 w-4 text-neutral-500" />
                    <Input
                      value={searchQuery}
                      onChange={(e) => handleSearchChange(e.target.value)}
                      placeholder="Produkt suchen..."
                      className="bg-neutral-800 border-none pl-9"
                      autoFocus
                    />
                  </div>
                  {searching && <p className="text-xs text-neutral-500">Suche...</p>}
                  {searchResults.length > 0 && (
                    <div className="max-h-48 overflow-y-auto rounded-lg border border-neutral-800">
                      {searchResults.map((r, i) => (
                        <button
                          key={i}
                          className="w-full px-3 py-2.5 text-left hover:bg-neutral-800 border-b border-neutral-800/50 last:border-0"
                          onClick={() => selectSearchResult(r)}
                        >
                          <p className="text-sm">{r.name}</p>
                          {r.brand && <p className="text-xs text-neutral-500">{r.brand}</p>}
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}

              {/* Food detail form (shown after selecting food) */}
              {foodName && (
                <>
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-medium">Details anpassen</p>
                    <button onClick={resetForm}>
                      <X className="h-4 w-4 text-neutral-500" />
                    </button>
                  </div>
                  <Input
                    value={foodName}
                    onChange={(e) => setFoodName(e.target.value)}
                    placeholder="Name"
                  />
                  <div className="flex gap-2">
                    <Input
                      type="number"
                      value={quantity}
                      onChange={(e) => setQuantity(Number(e.target.value))}
                      placeholder="Menge"
                      className="bg-neutral-800 border-none flex-1"
                    />
                    <div className="flex gap-1">
                      {(["g", "ml", "stück"] as QuantityUnit[]).map((u) => (
                        <button
                          key={u}
                          onClick={() => {
                            // "100 Stück" is never what was meant when switching.
                            // Switching to pieces: the current amount becomes one
                            // piece, so a 45 g portion stays 45 g instead of 100.
                            if (u === "stück" && quantityUnit !== "stück") {
                              setPieceWeight(grams);
                              setQuantity(1);
                            }
                            if (u !== "stück" && quantityUnit === "stück") setQuantity(grams);
                            setQuantityUnit(u);
                          }}
                          className={`rounded-lg px-3 py-2 text-xs font-medium ${
                            quantityUnit === u
                              ? "bg-cream text-on-cream"
                              : "bg-neutral-800 text-neutral-400"
                          }`}
                        >
                          {u}
                        </button>
                      ))}
                    </div>
                  </div>
                  {quantityUnit === "stück" && (
                    <label className="flex items-center justify-between gap-3 text-xs text-neutral-400">
                      Gewicht pro Stück (g)
                      <Input
                        type="number"
                        inputMode="decimal"
                        value={pieceWeight || ""}
                        onChange={(e) => setPieceWeight(Number(e.target.value))}
                        className="w-24 bg-neutral-800 border-none"
                      />
                    </label>
                  )}
                  <div className="grid grid-cols-4 gap-2">
                    <div className="space-y-1">
                      <label className="text-[10px] text-neutral-500">
                        kcal/100{quantityUnit === "ml" ? "ml" : "g"}
                      </label>
                      <Input
                        type="number"
                        value={baseCal || ""}
                        onChange={(e) => setBaseCal(Number(e.target.value))}
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] text-neutral-500">Protein</label>
                      <Input
                        type="number"
                        step="0.1"
                        value={baseProt || ""}
                        onChange={(e) => setBaseProt(Number(e.target.value))}
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] text-neutral-500">Carbs</label>
                      <Input
                        type="number"
                        step="0.1"
                        value={baseCarbs || ""}
                        onChange={(e) => setBaseCarbs(Number(e.target.value))}
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] text-neutral-500">Fett</label>
                      <Input
                        type="number"
                        step="0.1"
                        value={baseFat || ""}
                        onChange={(e) => setBaseFat(Number(e.target.value))}
                      />
                    </div>
                  </div>
                  {baseCal > 0 && (
                    <div className="flex items-center justify-between rounded-lg bg-neutral-800/60 px-3 py-2 text-xs">
                      <span className="text-neutral-400">
                        {quantityUnit === "stück"
                          ? `${quantity} St (${Math.round(grams)} g)`
                          : `${quantity}${quantityUnit}`}{" "}
                        =
                      </span>
                      <span className="font-medium text-orange-400">{liveCal} kcal</span>
                      <span className="text-green-400">P {liveProt}g</span>
                      <span className="text-amber-400">K {liveCarbs}g</span>
                      <span className="text-red-400">F {liveFat}g</span>
                    </div>
                  )}
                  <div className="flex gap-2">
                    <button
                      onClick={addEntry}
                      disabled={!foodName.trim() || saving || grams <= 0}
                      className="flex-1 rounded-xl bg-cream py-2.5 text-sm font-semibold text-on-cream disabled:opacity-30 active:scale-[0.98]"
                    >
                      {saving ? "Speichert..." : "Hinzufügen"}
                    </button>
                    <button
                      onClick={saveCustomFood}
                      disabled={!foodName.trim() || baseCal === 0}
                      className="rounded-xl bg-neutral-800 px-4 py-2.5 text-xs font-medium text-neutral-400 disabled:opacity-30 active:scale-[0.98]"
                    >
                      <Star className="h-4 w-4" />
                    </button>
                  </div>
                </>
              )}
            </div>
          ) : (
            <button
              onClick={() => setShowAddForm(true)}
              className="flex w-full items-center justify-center gap-2 surface p-3 text-sm text-neutral-400 active:scale-[0.98]"
            >
              <Plus className="h-4 w-4" /> Essen hinzufügen
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function MacroCard({
  label,
  current,
  goal,
  color,
}: {
  label: string;
  current: number;
  goal: number;
  color: string;
}) {
  const pct = Math.min((current / goal) * 100, 100);
  return (
    <div className="space-y-1.5">
      <span className="text-[10px] text-neutral-500">{label}</span>
      <p className="text-xs font-semibold">
        {Math.round(current)}
        <span className="text-neutral-600">/{goal}g</span>
      </p>
      <div className="h-1.5 overflow-hidden rounded-full bg-neutral-800">
        <div
          className="h-full rounded-full transition-all duration-300"
          style={{ width: `${pct}%`, backgroundColor: color }}
        />
      </div>
    </div>
  );
}
