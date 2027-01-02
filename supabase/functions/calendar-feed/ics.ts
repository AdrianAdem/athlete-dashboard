// Builds the training calendar (RFC 5545). Pure code, no Deno APIs, so that
// vitest can test it next to the app.

export interface FeedData {
  plans: { id: string; name: string }[];
  exercises: { plan_id: string; day_label: string }[];
  routines: {
    name: string;
    weekdays: number[] | null; // 0 = Monday
    start_date: string | null;
    end_date: string | null;
  }[];
  todos: { title: string; due_date: string }[];
}

const DAY_PATTERNS = [
  /\b(montag|mo)\b/i,
  /\b(dienstag|di)\b/i,
  /\b(mittwoch|mi)\b/i,
  /\b(donnerstag|do)\b/i,
  /\b(freitag|fr)\b/i,
  /\b(samstag|sa)\b/i,
  /\b(sonntag|so)\b/i,
];

/** Weekday (0 = Monday) named in a plan's day label, or null ("Tag A"). */
export function weekdayOf(label: string): number | null {
  const day = DAY_PATTERNS.findIndex((p) => p.test(label));
  return day === -1 ? null : day;
}

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function entriesFor(data: FeedData, date: string): { title: string; detail: string }[] {
  const weekday = (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7;
  const entries: { title: string; detail: string }[] = [];
  for (const plan of data.plans) {
    const labels = new Set(
      data.exercises
        .filter((e) => e.plan_id === plan.id && weekdayOf(e.day_label) === weekday)
        .map((e) => e.day_label),
    );
    for (const label of labels) {
      entries.push({ title: plan.name, detail: `${plan.name} (${label})` });
    }
  }
  for (const r of data.routines) {
    // Routines without weekdays run daily and would fill every day.
    if (!r.weekdays?.includes(weekday)) continue;
    if ((r.start_date && date < r.start_date) || (r.end_date && date > r.end_date)) continue;
    entries.push({ title: r.name, detail: `Routine: ${r.name}` });
  }
  for (const t of data.todos) {
    if (t.due_date === date) entries.push({ title: t.title, detail: `Aufgabe: ${t.title}` });
  }
  return entries;
}

const escapeText = (s: string) =>
  s
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n|\r/g, "\\n");

// Content lines are limited to 75 octets; continuation lines start with a space.
export function fold(line: string): string {
  const encoder = new TextEncoder();
  let out = "";
  let size = 0;
  for (const char of line) {
    const bytes = encoder.encode(char).length;
    if (size + bytes > 75) {
      out += "\r\n ";
      size = 1;
    }
    out += char;
    size += bytes;
  }
  return out;
}

/** One all-day event per training day from `today - 30` to `today + 180`. */
export function buildCalendar(data: FeedData, today: string, now: Date = new Date()): string {
  const stamp = now.toISOString().replace(/[-:]|\.\d{3}/g, "");
  const compact = (d: string) => d.replaceAll("-", "");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Latent//Athlete Dashboard//DE",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:Training",
    "REFRESH-INTERVAL;VALUE=DURATION:PT1H",
    "X-PUBLISHED-TTL:PT1H",
  ];
  for (let offset = -30; offset <= 180; offset++) {
    const date = addDays(today, offset);
    const entries = entriesFor(data, date);
    if (entries.length === 0) continue;
    lines.push(
      "BEGIN:VEVENT",
      // Stable per day, so a changed plan updates the event instead of adding one.
      `UID:training-${compact(date)}@athlete.latentdev.de`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${compact(date)}`,
      `DTEND;VALUE=DATE:${compact(addDays(date, 1))}`,
      `SUMMARY:${escapeText(`Training: ${[...new Set(entries.map((e) => e.title))].join(", ")}`)}`,
      `DESCRIPTION:${escapeText(entries.map((e) => e.detail).join("\n"))}`,
      "TRANSP:TRANSPARENT",
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}
