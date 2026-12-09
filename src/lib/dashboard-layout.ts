import { supabase } from "./supabase";
import { uid } from "./auth";

export type WidgetSize = "s" | "m" | "l";

/** Every widget the home screen knows, with the sizes it can take. */
export const WIDGET_SIZES = {
  kalorien: ["l", "m"],
  wasser: ["s", "m"],
  gewicht: ["s", "m"],
  training: ["m", "s"],
  routinen: ["s", "m"],
  todos: ["m", "l"],
  erholung: ["m", "s"],
  schnellzugriff: ["m"],
} as const satisfies Record<string, readonly WidgetSize[]>;

export type WidgetId = keyof typeof WIDGET_SIZES;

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

/** Next size in the widget's own cycle. */
export function nextSize(item: LayoutItem): WidgetSize {
  const allowed: readonly WidgetSize[] = WIDGET_SIZES[item.id];
  return allowed[(allowed.indexOf(item.size) + 1) % allowed.length];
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
