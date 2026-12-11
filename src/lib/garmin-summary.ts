import type { GarminHealthData, GarminHealthEntry } from "./garmin-service";

export type Pick = (d: GarminHealthData) => number | null | undefined;

/** Newest day (by date) where `pick` has a value, with that value. */
export function latestValue(
  entries: GarminHealthEntry[],
  pick: Pick,
): { date: string; value: number; data: GarminHealthData } | null {
  const sorted = [...entries].sort((a, b) => b.date.localeCompare(a.date));
  for (const e of sorted) {
    const v = e.data ? pick(e.data) : null;
    if (v != null && Number.isFinite(v)) return { date: e.date, value: v, data: e.data };
  }
  return null;
}

/**
 * Values of the newest `days` stored days, oldest first (for trend lines and
 * "Ø 7 Tage"); days without a value are skipped, not filled in from earlier.
 */
export function series(entries: GarminHealthEntry[], pick: Pick, days = 7): number[] {
  return [...entries]
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-days)
    .map((e) => (e.data ? pick(e.data) : null))
    .filter((v): v is number => v != null && Number.isFinite(v));
}

/** "7:29" for a duration in seconds. */
export function hoursMinutes(sec: number): string {
  const total = Math.round(sec / 60);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

const HRV_STATUS: Record<string, string> = {
  BALANCED: "Ausgeglichen",
  UNBALANCED: "Unausgeglichen",
  LOW: "Niedrig",
  POOR: "Schlecht",
};

/** Garmin's HRV status in German; unknown codes pass through unchanged. */
export function hrvStatus(code: string | null | undefined): string | null {
  if (!code) return null;
  return HRV_STATUS[code] ?? code;
}
