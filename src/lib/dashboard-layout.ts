import { supabase } from "./supabase";
import { uid } from "./auth";

export type WidgetSize = "s" | "m" | "l";

/**
 * Every widget the home screen knows, with the sizes it can take. The first
 * size is the one a newly added widget starts in.
 */
export const WIDGET_SIZES = {
  kalorien: ["l", "m", "s"],
  wasser: ["s", "m", "l"],
  gewicht: ["s", "m", "l"],
  training: ["m", "s", "l"],
  routinen: ["s", "m", "l"],
  todos: ["m", "s", "l"],
  erholung: ["s", "m", "l"],
  ruhepuls: ["s", "m", "l"],
  hrv: ["s", "m", "l"],
  schlaf: ["m", "s", "l"],
  stress: ["s", "m", "l"],
  schritte: ["s", "m", "l"],
  schnellzugriff: ["m", "s", "l"],
} as const satisfies Record<string, readonly WidgetSize[]>;

export type WidgetId = keyof typeof WIDGET_SIZES;

/**
 * Where a widget's data comes from. The add sheet lists providers first, so
 * someone without a Garmin watch never has to scroll past Garmin widgets.
 * A provider with no widgets yet has no integration and is shown as such.
 */
export const WIDGET_PROVIDERS = [
  {
    id: "app",
    name: "Athlete Dashboard",
    widgets: ["kalorien", "wasser", "gewicht", "training", "routinen", "todos", "schnellzugriff"],
  },
  {
    id: "garmin",
    name: "Garmin",
    widgets: ["erholung", "ruhepuls", "hrv", "schlaf", "stress", "schritte"],
  },
  { id: "apple-health", name: "Apple Health", widgets: [] },
  { id: "health-connect", name: "Health Connect", widgets: [] },
  { id: "oura", name: "Oura", widgets: [] },
  { id: "whoop", name: "Whoop", widgets: [] },
  { id: "polar", name: "Polar", widgets: [] },
] as const satisfies readonly { id: string; name: string; widgets: readonly WidgetId[] }[];
export type ProviderId = (typeof WIDGET_PROVIDERS)[number]["id"];

export interface LayoutItem {
  id: WidgetId;
  size: WidgetSize;
}

/** Order on first launch. Garmin and the shortcuts are opt-in. */
export const DEFAULT_LAYOUT: LayoutItem[] = [
  { id: "kalorien", size: "l" },
  { id: "wasser", size: "s" },
  { id: "gewicht", size: "s" },
  { id: "training", size: "m" },
  { id: "routinen", size: "m" },
  { id: "todos", size: "m" },
];

const isWidgetId = (v: unknown): v is WidgetId =>
  typeof v === "string" && Object.prototype.hasOwnProperty.call(WIDGET_SIZES, v);

/**
 * Turns whatever the database holds into a valid layout: unknown widgets
 * (removed in a later version) and duplicates are dropped, a size the widget
 * does not support falls back to its first size. Anything that is not a list
 * yields the default layout. An empty list is kept: the user removed them all.
 */
export function normalizeLayout(raw: unknown): LayoutItem[] {
  if (!Array.isArray(raw)) return DEFAULT_LAYOUT.map((i) => ({ ...i }));
  const seen = new Set<WidgetId>();
  const out: LayoutItem[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const { id, size } = entry as { id?: unknown; size?: unknown };
    if (!isWidgetId(id) || seen.has(id)) continue;
    seen.add(id);
    const allowed: readonly WidgetSize[] = WIDGET_SIZES[id];
    out.push({
      id,
      size: allowed.includes(size as WidgetSize) ? (size as WidgetSize) : allowed[0],
    });
  }
  return out;
}

/** Next size when tapping the size grip: always small, medium, large, small. */
export function nextSize(item: LayoutItem): WidgetSize {
  const allowed: readonly WidgetSize[] = WIDGET_SIZES[item.id];
  const order = (["s", "m", "l"] as const).filter((s) => allowed.includes(s));
  return order[(order.indexOf(item.size) + 1) % order.length];
}

/** Widgets not on the home screen, in registry order. */
export function hiddenWidgets(layout: LayoutItem[]): WidgetId[] {
  const shown = new Set(layout.map((i) => i.id));
  return (Object.keys(WIDGET_SIZES) as WidgetId[]).filter((id) => !shown.has(id));
}

/** The saved layout, or the default when this user never saved one. */
export async function loadLayout(): Promise<LayoutItem[]> {
  const { data, error } = await supabase
    .from("dashboard_layouts")
    .select("widgets")
    .eq("user_id", uid())
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data ? normalizeLayout(data.widgets) : normalizeLayout(undefined);
}

// updated_at is stamped by the database (trigger), never by the client.
export async function saveLayout(layout: LayoutItem[]): Promise<void> {
  const { error } = await supabase
    .from("dashboard_layouts")
    .upsert({ user_id: uid(), widgets: layout }, { onConflict: "user_id" });
  if (error) throw new Error(error.message);
}

/** Grid cells per size, iOS style: small 1x1, medium 2x1, large 2x2. */
const CELLS: Record<WidgetSize, { cols: number; rows: number }> = {
  s: { cols: 1, rows: 1 },
  m: { cols: 2, rows: 1 },
  l: { cols: 2, rows: 2 },
};

/**
 * The allowed size whose box is closest to where the user dragged the corner.
 * `w`/`h` are the dragged box, `cell` the width and height of one grid cell.
 */
export function sizeForDrag(
  item: LayoutItem,
  w: number,
  h: number,
  cell: { w: number; h: number; gap: number },
): WidgetSize {
  const box = (s: WidgetSize) => ({
    w: CELLS[s].cols * cell.w + (CELLS[s].cols - 1) * cell.gap,
    h: CELLS[s].rows * cell.h + (CELLS[s].rows - 1) * cell.gap,
  });
  const allowed: readonly WidgetSize[] = WIDGET_SIZES[item.id];
  let best = item.size;
  let bestDist = Infinity;
  for (const s of allowed) {
    const b = box(s);
    const d = Math.hypot(b.w - w, b.h - h);
    if (d < bestDist) {
      bestDist = d;
      best = s;
    }
  }
  return best;
}
