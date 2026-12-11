import { describe, expect, it } from "vitest";
import { hoursMinutes, hrvStatus, latestValue, series } from "./garmin-summary";
import type { GarminHealthEntry } from "./garmin-service";

const day = (date: string, resting: number | null): GarminHealthEntry => ({
  date,
  data: { date, heart_rate: { resting, min: null, max: null } },
});

describe("garmin summary", () => {
  const entries = [
    day("2026-07-10", 52),
    day("2026-07-12", null),
    day("2026-07-11", 50),
    day("2026-07-09", 54),
  ];
  const rhr = (d: GarminHealthEntry["data"]) => d.heart_rate?.resting;

  it("takes the newest day that has a value", () => {
    expect(latestValue(entries, rhr)).toMatchObject({ date: "2026-07-11", value: 50 });
    expect(latestValue([day("2026-07-12", null)], rhr)).toBeNull();
  });

  it("builds an oldest-first series of present values", () => {
    expect(series(entries, rhr)).toEqual([54, 52, 50]);
    // the newest two days are the 11th and the 12th, which has no value
    expect(series(entries, rhr, 2)).toEqual([50]);
  });

  it("formats durations and statuses", () => {
    expect(hoursMinutes(26940)).toBe("7:29");
    expect(hoursMinutes(3599)).toBe("1:00");
    expect(hrvStatus("BALANCED")).toBe("Ausgeglichen");
    expect(hrvStatus(null)).toBeNull();
  });
});
