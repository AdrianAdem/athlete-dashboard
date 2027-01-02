import { describe, expect, it } from "vitest";
import {
  buildCalendar,
  fold,
  weekdayOf,
  type FeedData,
} from "../../supabase/functions/calendar-feed/ics.ts";

const data: FeedData = {
  plans: [{ id: "p1", name: "Push, Pull" }],
  exercises: [
    { plan_id: "p1", day_label: "Montag" },
    { plan_id: "p1", day_label: "Montag" },
    { plan_id: "p1", day_label: "Tag A" },
  ],
  routines: [
    { name: "Mobility", weekdays: [0], start_date: null, end_date: "2027-01-05" },
    { name: "Täglich", weekdays: null, start_date: null, end_date: null },
  ],
  todos: [{ title: "Testlauf", due_date: "2027-01-06" }],
};
// 2027-01-04 is a Monday.
const ics = buildCalendar(data, "2027-01-04", new Date("2027-01-04T08:00:00Z"));
const event = (date: string) =>
  ics.split("BEGIN:VEVENT").find((e) => e.includes(`UID:training-${date}@`));

describe("calendar feed", () => {
  it("reads the weekday from a day label", () => {
    expect(weekdayOf("Montag")).toBe(0);
    expect(weekdayOf("Do - Beine")).toBe(3);
    expect(weekdayOf("Tag A")).toBeNull();
    expect(weekdayOf("Modus")).toBeNull();
  });

  it("puts plan and routine into one all-day event", () => {
    expect(event("20270104")).toContain("DTSTART;VALUE=DATE:20270104\r\nDTEND;VALUE=DATE:20270105");
    expect(event("20270104")).toContain("SUMMARY:Training: Push\\, Pull\\, Mobility\r\n");
  });

  it("respects the routine's end date and skips daily routines", () => {
    expect(event("20270111")).toContain("SUMMARY:Training: Push\\, Pull\r\n");
    expect(event("20270105")).toBeUndefined();
    expect(ics).not.toContain("Täglich");
  });

  it("adds dated tasks", () => {
    expect(event("20270106")).toContain("SUMMARY:Training: Testlauf");
  });

  it("folds long lines at 75 octets", () => {
    const folded = fold(`SUMMARY:${"ü".repeat(100)}`);
    for (const line of folded.split("\r\n")) {
      expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    }
    expect(folded.replaceAll("\r\n ", "")).toBe(`SUMMARY:${"ü".repeat(100)}`);
  });
});
