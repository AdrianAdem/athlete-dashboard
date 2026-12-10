import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { RefreshCw, Activity, Link2, Play, X, Trophy } from "lucide-react";
import { PageHeader } from "@/components/glass/page-header";
import { GlassButton } from "@/components/glass/glass-button";
import { Num, signed } from "@/components/glass/num";
import { matrixNumber } from "@/components/glass/dot-matrix-glyphs";
import { WidgetCard } from "@/features/dashboard/widget-card";
import { useNavigate } from "react-router-dom";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { getCardioActivities, syncStravaActivities, getStravaStatus } from "@/lib/strava-service";
import type { CardioActivity } from "@/types/database";
import { cn } from "@/lib/utils";
import {
  activityLabels,
  activityAccent,
  decodePolyline,
  formatDuration,
  formatPace,
  formatDistance,
  getWeekStart,
  getPrevWeekStart,
  getDayOfWeek,
  groupByWeek,
  computeBadges,
  getPolyline,
  cartoTiles,
  MAP_ATTRIBUTION,
} from "./ausdauer-utils";
import { TabStats } from "./tab-stats";
import { TabGoals } from "./tab-goals";
import { TabRoutes } from "./tab-routes";

type SubTab = "feed" | "statistiken" | "ziele" | "routen";

// ── Week Dashboard (always visible) ──────────────────────────────
function WeekDashboard({ activities }: { activities: CardioActivity[] }) {
  const ws = getWeekStart(new Date());
  const pws = getPrevWeekStart(new Date());
  const pwe = new Date(pws);
  pwe.setDate(pwe.getDate() + 7);

  const thisWeek = activities.filter((a) => new Date(a.start_date) >= ws);
  const prevWeek = activities.filter((a) => {
    const d = new Date(a.start_date);
    return d >= pws && d < pwe;
  });

  const weekKm = thisWeek.reduce((s, a) => s + (a.distance_m ?? 0), 0) / 1000;
  const prevKm = prevWeek.reduce((s, a) => s + (a.distance_m ?? 0), 0) / 1000;
  const weekTime = thisWeek.reduce((s, a) => s + (a.moving_time_sec ?? 0), 0);
  const weekCount = thisWeek.length;

  const runs = thisWeek.filter((a) => a.activity_type === "run" && a.avg_pace_sec_per_km != null);
  const avgPace =
    runs.length > 0 ? runs.reduce((s, a) => s + a.avg_pace_sec_per_km!, 0) / runs.length : null;

  const diff = weekKm - prevKm;

  // Daily km bars (Mo-So)
  const dailyKm = Array(7).fill(0);
  for (const a of thisWeek) {
    const idx = getDayOfWeek(new Date(a.start_date));
    dailyKm[idx] += (a.distance_m ?? 0) / 1000;
  }
  const maxDay = Math.max(...dailyKm, 0.1);
  const days = ["M", "D", "M", "D", "F", "S", "S"];
  const today = getDayOfWeek(new Date());

  return (
    <div className="h-[250px]">
      <WidgetCard
        color="blue"
        title="Diese Woche"
        sub={`${weekCount} Aktivität${weekCount !== 1 ? "en" : ""} · ${formatDuration(weekTime)}`}
        foot={
          <>
            <span>{prevKm > 0 ? `${signed(diff)} km zur Vorwoche` : "Vorwoche: 0 km"}</span>
            {avgPace && <span>{formatPace(avgPace)} /km</span>}
          </>
        }
      >
        <div className="w-mid">
          <Num
            text={matrixNumber(weekKm, 1)}
            unit="km"
            dot={7}
            label={`${matrixNumber(weekKm, 1)} Kilometer diese Woche`}
          />
          {/* Daily distance, Monday to Sunday; today carries the yellow marker */}
          <div className="flex h-9 w-full items-end gap-1.5" aria-hidden="true">
            {dailyKm.map((km, i) => (
              <div key={i} className="flex flex-1 flex-col items-center gap-1">
                <div
                  className="w-2.5 rounded-full"
                  style={{
                    height: `${Math.max((km / maxDay) * 26, 4)}px`,
                    background:
                      i === today
                        ? "var(--marker)"
                        : km > 0
                          ? "rgba(255,255,255,0.85)"
                          : "rgba(255,255,255,0.2)",
                  }}
                />
                <span
                  className={cn(
                    "text-[9px] font-semibold",
                    i === today ? "text-white" : "text-white/55",
                  )}
                >
                  {days[i]}
                </span>
              </div>
            ))}
          </div>
        </div>
      </WidgetCard>
    </div>
  );
}

// ── Leaflet map with gradient route ──────────────────────────────
function LazyRouteMap({ polyline, accentColor }: { polyline: string; accentColor: string }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const initialized = useRef(false);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !initialized.current) {
          initialized.current = true;
          const coords = decodePolyline(polyline);
          if (coords.length < 2) return;

          const map = L.map(el, {
            zoomControl: false,
            attributionControl: true,
            dragging: false,
            scrollWheelZoom: false,
            doubleClickZoom: false,
            touchZoom: false,
            keyboard: false,
          });

          L.tileLayer(cartoTiles(), { maxZoom: 19, attribution: MAP_ATTRIBUTION }).addTo(map);

          // One solid line in the sport colour; start is a hollow ring,
          // finish a filled dot, both in the page ink so they read on
          // either tile style.
          const ink = document.documentElement.dataset.theme === "light" ? "#141312" : "#ffffff";
          L.polyline(coords, {
            color: accentColor,
            weight: 3,
            opacity: 1,
            lineCap: "round",
            lineJoin: "round",
            interactive: false,
          }).addTo(map);
          map.fitBounds(L.latLngBounds(coords), { padding: [24, 24] });
          L.circleMarker(coords[0], {
            radius: 4,
            color: ink,
            weight: 2,
            fillColor: accentColor,
            fillOpacity: 1,
            interactive: false,
          }).addTo(map);
          L.circleMarker(coords[coords.length - 1], {
            radius: 4,
            color: ink,
            weight: 2,
            fillColor: ink,
            fillOpacity: 1,
            interactive: false,
          }).addTo(map);

          mapRef.current = map;
          observer.disconnect();
        }
      },
      { rootMargin: "200px" },
    );

    observer.observe(el);
    return () => {
      observer.disconnect();
      mapRef.current?.remove();
    };
  }, [polyline, accentColor]);

  return (
    <div className="relative z-0 isolate h-[176px] w-full overflow-hidden rounded-[18px]">
      <div
        ref={containerRef}
        className="absolute inset-0 bg-[#141312] in-data-[theme=light]:bg-[#e6e3de]"
      />
    </div>
  );
}

// ── Activity cards ───────────────────────────────────────────────
function useActivityMeta(activity: CardioActivity) {
  return {
    label: activityLabels[activity.activity_type] ?? activity.activity_type,
    accent: activityAccent[activity.activity_type] ?? "#FC4C02",
    date: new Date(activity.start_date),
  };
}

function activityKicker(label: string, date: Date) {
  const day = date.toLocaleDateString("de-DE", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
  const time = date.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
  return `${label} · ${day} · ${time}`;
}

function Stat({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <div className="min-w-0">
      <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--mute)]">
        {label}
      </p>
      <p className="mt-0.5 truncate text-[22px] leading-none font-extrabold tracking-[-0.02em] tabular-nums [font-stretch:112%]">
        {value}
        {unit && (
          <span className="ml-0.5 text-[12px] font-semibold text-[var(--mute)]">{unit}</span>
        )}
      </p>
    </div>
  );
}

function ActivityCard({
  activity,
  badge,
  onClick,
}: {
  activity: CardioActivity;
  badge: string | null;
  onClick: () => void;
}) {
  const polyline = getPolyline(activity);
  const { label, accent, date } = useActivityMeta(activity);
  const isRun = activity.activity_type === "run";
  const km = activity.distance_m != null ? activity.distance_m / 1000 : null;

  const extras = [
    activity.elevation_gain_m != null && activity.elevation_gain_m > 0
      ? `${Math.round(activity.elevation_gain_m)} hm`
      : null,
    activity.avg_heartrate != null ? `${Math.round(activity.avg_heartrate)} bpm` : null,
    activity.calories != null && activity.calories > 0 ? `${activity.calories} kcal` : null,
  ].filter(Boolean);
  const hasStats =
    (km != null && km > 0) ||
    activity.moving_time_sec != null ||
    (isRun ? activity.avg_pace_sec_per_km != null : (activity.avg_speed_ms ?? 0) > 0);

  return (
    <article className="panel relative !p-2 transition-transform has-[>button:active]:scale-[0.99]">
      {/* Whole card is one tap target. The map sits above it with pointer
          events off, so only the map's attribution links stay tappable and
          they are no longer nested inside the button. */}
      <button
        type="button"
        onClick={onClick}
        aria-label={`${activity.name ?? label}, ${activityKicker(label, date)}`}
        className="absolute inset-0 rounded-[26px]"
      />
      {polyline && (
        <div className="pointer-events-none relative z-10">
          <LazyRouteMap polyline={polyline} accentColor={accent} />
        </div>
      )}

      <div className="pointer-events-none relative px-2.5 pt-3.5 pb-2">
        <div className="flex items-start justify-between gap-3">
          <p className="text-[12px] font-medium text-[var(--mute)]">
            {activityKicker(label, date)}
          </p>
          {badge && (
            <span
              className="flex flex-none items-center gap-1 text-[11px] font-bold"
              style={{ color: accent }}
            >
              <Trophy className="h-3 w-3" aria-hidden />
              {badge}
            </span>
          )}
        </div>
        <h3 className="mt-1 truncate text-[19px] leading-tight font-black tracking-[-0.02em] [font-stretch:125%]">
          {activity.name ?? label}
        </h3>

        {hasStats && (
          <div className="mt-4 grid grid-cols-3 gap-3">
            {km != null && km > 0 && (
              <Stat
                label="Distanz"
                value={km.toLocaleString("de-DE", {
                  minimumFractionDigits: 1,
                  maximumFractionDigits: 1,
                })}
                unit="km"
              />
            )}
            {isRun && activity.avg_pace_sec_per_km != null && (
              <Stat label="Pace" value={formatPace(activity.avg_pace_sec_per_km)} unit="/km" />
            )}
            {!isRun && activity.avg_speed_ms != null && activity.avg_speed_ms > 0 && (
              <Stat
                label="Tempo"
                value={(activity.avg_speed_ms * 3.6).toLocaleString("de-DE", {
                  maximumFractionDigits: 1,
                })}
                unit="km/h"
              />
            )}
            {activity.moving_time_sec != null && (
              <Stat label="Zeit" value={formatDuration(activity.moving_time_sec)} />
            )}
          </div>
        )}

        {extras.length > 0 && (
          <p className="mt-3 border-t border-ink/[0.08] pt-2.5 text-[12px] text-[var(--mute)] tabular-nums">
            {extras.join("  ·  ")}
          </p>
        )}
      </div>
    </article>
  );
}

function CompactCard({
  activity,
  badge,
  onClick,
}: {
  activity: CardioActivity;
  badge: string | null;
  onClick: () => void;
}) {
  const { label, accent, date } = useActivityMeta(activity);

  return (
    <button
      type="button"
      onClick={onClick}
      className="panel flex w-full items-center gap-3 !px-4 !py-3 text-left active:scale-[0.99] transition-transform"
    >
      <span
        aria-hidden
        className="h-8 w-1 flex-none rounded-full"
        style={{ backgroundColor: accent }}
      />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-bold">{activity.name ?? label}</p>
        <p className="text-[12px] text-[var(--mute)]">{activityKicker(label, date)}</p>
      </div>
      <div className="flex-none text-right tabular-nums">
        {activity.distance_m != null && activity.distance_m > 0 && (
          <p className="text-[15px] font-extrabold">{formatDistance(activity.distance_m)}</p>
        )}
        {activity.moving_time_sec != null && (
          <p className="text-[12px] text-[var(--mute)]">
            {formatDuration(activity.moving_time_sec)}
          </p>
        )}
      </div>
      {badge && (
        <>
          <Trophy className="h-3.5 w-3.5 flex-none" style={{ color: accent }} aria-hidden />
          <span className="sr-only">{badge}</span>
        </>
      )}
    </button>
  );
}

function WeekHeader({
  label,
  dist,
  time,
  count,
}: {
  label: string;
  dist: number;
  time: number;
  count: number;
}) {
  return (
    <div className="flex items-center gap-3 py-2">
      <div className="h-px flex-1 bg-neutral-800" />
      <div className="flex items-center gap-2 text-[10px] text-neutral-500">
        <span className="font-semibold uppercase tracking-wider">{label}</span>
        <span className="text-neutral-600">·</span>
        <span>{formatDistance(dist)}</span>
        <span className="text-neutral-600">·</span>
        <span>{formatDuration(time)}</span>
        <span className="text-neutral-600">·</span>
        <span>
          {count} {count === 1 ? "Aktivität" : "Aktivitäten"}
        </span>
      </div>
      <div className="h-px flex-1 bg-neutral-800" />
    </div>
  );
}

// ── Feed tab content ─────────────────────────────────────────────
function TabFeed({
  activities,
  navigate,
}: {
  activities: CardioActivity[];
  navigate: (path: string) => void;
}) {
  const weeks = useMemo(() => groupByWeek(activities), [activities]);
  const badges = useMemo(() => computeBadges(activities), [activities]);

  if (activities.length === 0) return null;

  return (
    <div className="space-y-3">
      {weeks.map((week, wi) => (
        <div key={week.weekLabel + week.weekNum} className="space-y-3">
          <WeekHeader
            label={week.weekLabel}
            dist={week.totalDist}
            time={week.totalTime}
            count={week.count}
          />
          {week.items.map((a, ai) => {
            const isFirst = wi === 0 && ai === 0;
            const isShort = (a.distance_m ?? 0) < 2000 && !isFirst;
            const badge = badges.get(a.id) ?? null;

            return isShort ? (
              <CompactCard
                key={a.id}
                activity={a}
                badge={badge}
                onClick={() => navigate(`/ausdauer/${a.id}`)}
              />
            ) : (
              <ActivityCard
                key={a.id}
                activity={a}
                badge={badge}
                onClick={() => navigate(`/ausdauer/${a.id}`)}
              />
            );
          })}
        </div>
      ))}
    </div>
  );
}

// ── Main page ────────────────────────────────────────────────────
const ACTIVITY_TYPES = [
  { key: "run", label: "Laufen", icon: "\u{1F3C3}" },
  { key: "ride", label: "Radfahren", icon: "\u{1F6B4}" },
  { key: "walk", label: "Gehen", icon: "\u{1F6B6}" },
  { key: "hike", label: "Wandern", icon: "\u{1F97E}" },
];

const SUB_TABS: { key: SubTab; label: string }[] = [
  { key: "feed", label: "Feed" },
  { key: "statistiken", label: "Statistiken" },
  { key: "ziele", label: "Ziele" },
  { key: "routen", label: "Routen" },
];

export function AusdauerPage() {
  const navigate = useNavigate();
  const [activities, setActivities] = useState<CardioActivity[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [stravaConnected, setStravaConnected] = useState(false);
  const [showStartMenu, setShowStartMenu] = useState(false);
  const [activeTab, setActiveTab] = useState<SubTab>("feed");

  const [loadError, setLoadError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    // allSettled: the Strava status comes from an edge function and fails
    // offline, but the activities live in our own table and should still show.
    // Stats, goals and records all derive from this list, so it must hold more
    // than the latest few; 500 covers years of training for one person.
    const [acts, status] = await Promise.allSettled([getCardioActivities(500), getStravaStatus()]);
    if (acts.status === "fulfilled") {
      setActivities(acts.value as CardioActivity[]);
      setLoadError(null);
    } else setLoadError("Aktivitäten konnten nicht geladen werden");
    if (status.status === "fulfilled") setStravaConnected(status.value.connected);
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleSync = async () => {
    setSyncing(true);
    setLoadError(null);
    try {
      const result = await syncStravaActivities();
      await fetchData();
      if (result.skipped > 0) {
        setLoadError(`${result.skipped} Aktivitäten konnten nicht gespeichert werden`);
      }
    } catch (err) {
      setLoadError(`Sync fehlgeschlagen: ${(err as Error).message}`);
    } finally {
      setSyncing(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center text-neutral-500">Laden...</div>
    );
  }

  // Not connected empty state
  if (!stravaConnected && activities.length === 0) {
    return (
      <div className="flex flex-col items-center gap-6 p-4 py-24 text-center">
        <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-[#FC4C02]/15">
          <span className="text-4xl font-black text-[#FC4C02]">S</span>
        </div>
        <div className="space-y-2">
          <h2 className="text-xl font-bold">Mit Strava verbinden</h2>
          <p className="text-sm text-neutral-500 max-w-[260px]">
            Verbinde dein Strava-Konto um Lauf-, Rad- und Schwimmaktivitäten automatisch zu
            synchronisieren.
          </p>
        </div>
        <button
          onClick={() => navigate("/einstellungen")}
          className="flex items-center gap-2 rounded-xl bg-[#FC4C02] px-6 py-3 text-sm font-bold text-white active:scale-[0.97] transition-transform"
        >
          <Link2 className="h-4 w-4" />
          Verbinden
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-3 p-4 pb-28">
      <PageHeader
        className="-mx-4 -mt-4 pb-1"
        kicker="Laufen & Rad"
        title="Ausdauer"
        actions={
          stravaConnected ? (
            <GlassButton className="px-4" onClick={handleSync} disabled={syncing}>
              <RefreshCw
                className={cn("h-[18px] w-[18px]", syncing && "animate-spin")}
                aria-hidden
              />
              <span>{syncing ? "Sync…" : "Sync"}</span>
            </GlassButton>
          ) : undefined
        }
      />

      {loadError && (
        <p role="alert" className="rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-400">
          {loadError}
        </p>
      )}

      {/* Week dashboard */}
      {activities.length > 0 && <WeekDashboard activities={activities} />}

      {/* Connected but empty */}
      {stravaConnected && activities.length === 0 && (
        <div className="flex flex-col items-center gap-4 surface py-12 text-center">
          <Activity className="h-12 w-12 text-neutral-600" />
          <div>
            <p className="text-sm text-neutral-400">Keine Aktivitäten</p>
            <p className="text-xs text-neutral-600 mt-1">
              Tippe auf Sync um Strava-Aktivitäten zu laden
            </p>
          </div>
        </div>
      )}

      {/* Sub-tab navigation */}
      {activities.length > 0 && (
        <div className="flex gap-1 rounded-full bg-ink/[0.06] p-1 shadow-[inset_0_0_0_0.75px_var(--color-border)]">
          {SUB_TABS.map((tab) => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={cn(
                "h-11 flex-1 rounded-full text-[13px] font-semibold transition-colors",
                activeTab === tab.key ? "bg-cream text-on-cream" : "text-ink/60",
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>
      )}

      {/* Tab content */}
      {activities.length > 0 && (
        <>
          {activeTab === "feed" && <TabFeed activities={activities} navigate={navigate} />}
          {activeTab === "statistiken" && <TabStats activities={activities} />}
          {activeTab === "ziele" && <TabGoals activities={activities} />}
          {activeTab === "routen" && <TabRoutes activities={activities} />}
        </>
      )}

      {/* FAB */}
      <button
        onClick={() => setShowStartMenu(true)}
        className="fixed bottom-20 right-4 z-50 flex h-14 w-14 items-center justify-center rounded-full bg-[#FC4C02] shadow-lg shadow-[#FC4C02]/30 active:scale-90 transition-transform animate-fab-pulse"
      >
        <Play className="h-6 w-6 text-white ml-0.5" />
      </button>

      {/* Activity type picker */}
      {showStartMenu && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm"
          onClick={() => setShowStartMenu(false)}
        >
          <div
            className="w-full max-w-md glass-sheet rounded-t-[30px] p-5 pb-[calc(env(safe-area-inset-bottom,0px)+2rem)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold">Training starten</h3>
              <button
                onClick={() => setShowStartMenu(false)}
                className="rounded-lg bg-neutral-800 p-1.5 active:scale-95"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {ACTIVITY_TYPES.map((t) => {
                const accent = activityAccent[t.key] ?? "#FC4C02";
                return (
                  <button
                    key={t.key}
                    onClick={() => navigate(`/ausdauer/training?type=${t.key}`)}
                    className="flex items-center gap-3 rounded-xl bg-neutral-800 p-4 active:scale-[0.97] transition-transform"
                    style={{ borderLeft: `3px solid ${accent}` }}
                  >
                    <span className="text-2xl">{t.icon}</span>
                    <span className="text-sm font-semibold">{t.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
