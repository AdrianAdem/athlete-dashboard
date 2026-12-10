import { describe, it, expect, vi, beforeEach } from "vitest";

// Day bounds depend on the device time zone. `npm test` pins TZ to
// Europe/Berlin, so the expected UTC values below include the 23- and
// 25-hour daylight-saving days.

const calls: { method: string; args: unknown[] }[] = [];
let result: { data: unknown; error: { message: string } | null } = { data: [], error: null };

// Minimal chainable stand-in for the Supabase query builder.
vi.mock("./supabase", () => {
  const builder: Record<string, unknown> = {};
  for (const m of ["from", "select", "eq", "gte", "lte"]) {
    builder[m] = (...args: unknown[]) => {
      calls.push({ method: m, args });
      return builder;
    };
  }
  builder.then = (resolve: (v: unknown) => void) => resolve(result);
  return { supabase: builder, functionHeaders: async () => ({}) };
});
vi.mock("./auth", () => ({ uid: () => "user-1" }));
vi.mock("./platform", () => ({ isNative: false }));

const { getBurnedCalories } = await import("./strava-service");

const arg = (method: string) => calls.find((c) => c.method === method)!.args;

describe("getBurnedCalories", () => {
  beforeEach(() => {
    calls.length = 0;
    result = { data: [], error: null };
  });

  it("sums the user's activity calories and skips empty values", async () => {
    result.data = [{ calories: 558 }, { calories: null }, { calories: 210 }];
    expect(await getBurnedCalories("2026-12-10")).toBe(768);
    expect(arg("eq")).toEqual(["user_id", "user-1"]);
    expect(arg("gte")).toEqual(["start_date", "2026-12-09T23:00:00.000Z"]);
    expect(arg("lte")).toEqual(["start_date", "2026-12-10T22:59:59.999Z"]);
  });

  it("covers the 23-hour day when clocks go forward", async () => {
    await getBurnedCalories("2026-03-29");
    expect(arg("gte")[1]).toBe("2026-03-28T23:00:00.000Z");
    expect(arg("lte")[1]).toBe("2026-03-29T21:59:59.999Z");
  });

  it("covers the 25-hour day when clocks go back", async () => {
    await getBurnedCalories("2026-10-25");
    expect(arg("gte")[1]).toBe("2026-10-24T22:00:00.000Z");
    expect(arg("lte")[1]).toBe("2026-10-25T22:59:59.999Z");
  });

  it("throws when the query fails", async () => {
    result = { data: null, error: { message: "boom" } };
    await expect(getBurnedCalories("2026-12-10")).rejects.toThrow("boom");
  });
});
