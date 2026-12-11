import { useEffect, useRef, useState } from "react";
import {
  Activity,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleDot,
  Heart,
  HeartPulse,
  Minus,
  Plus,
  SlidersHorizontal,
  Watch,
  type LucideIcon,
} from "lucide-react";
import {
  DndContext,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
  type UniqueIdentifier,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { cn } from "@/lib/utils";
import { GlassButton } from "@/components/glass/glass-button";
import { Description as DialogDescription } from "@radix-ui/react-dialog";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import {
  WIDGET_PROVIDERS,
  WIDGET_SIZES,
  hiddenWidgets,
  loadLayout,
  nextSize,
  sizeForDrag,
  normalizeLayout,
  saveLayout,
  type LayoutItem,
  type ProviderId,
  type WidgetSize,
  type WidgetId,
} from "@/lib/dashboard-layout";
import { useDashboardData, type DataSource } from "./use-dashboard-data";
import { WIDGETS, type WidgetProps } from "./widgets";
import type { WidgetColor } from "./widget-card";
import { siGarmin } from "simple-icons";
import whoopPuck from "@/assets/logos/whoop-puck.svg";
import appIcon from "@/assets/logos/app-icon.png";
import healthConnectLogo from "@/assets/logos/health-connect.png";

function greeting(hour: number): string {
  if (hour < 11) return "Morgen";
  if (hour < 18) return "Hallo";
  return "Abend";
}

export function DashboardPage() {
  const { data, loading, failed, reload, toggleTodo, todoError } = useDashboardData();
  const [layout, setLayout] = useState<LayoutItem[] | null>(null);
  const [layoutFailed, setLayoutFailed] = useState(false);
  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState(false);
  // The add sheet starts on the provider list; picking one shows its widgets.
  const [provider, setProvider] = useState<ProviderId | null>(null);
  // Reset when opening, not closing: the sheet still slides out for 300ms
  // and would visibly jump back to the list.
  const openAdd = (open: boolean) => {
    if (open) setProvider(null);
    setAdding(open);
  };
  // Switching level removes the focused button; move focus to where a
  // VoiceOver user expects it (the back button, or the provider they left).
  const backRef = useRef<HTMLButtonElement>(null);
  const providerRows = useRef<Partial<Record<ProviderId, HTMLButtonElement | null>>>({});
  const lastProvider = useRef<ProviderId | null>(null);
  useEffect(() => {
    if (!adding) return;
    if (provider) backRef.current?.focus();
    else if (lastProvider.current) providerRows.current[lastProvider.current]?.focus();
    lastProvider.current = provider;
  }, [adding, provider]);
  const [saveError, setSaveError] = useState(false);
  const [saving, setSaving] = useState(false);
  const saved = useRef<LayoutItem[]>([]);
  // Widgets size their numerals from the window width; re-render on rotation
  // or Split View so they pick up the new room.
  const [, setViewportWidth] = useState(() => window.innerWidth);
  useEffect(() => {
    const onResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  useEffect(() => {
    loadLayout()
      .then((l) => {
        saved.current = l;
        setLayout(l);
      })
      .catch((err: unknown) => {
        // The default still shows, but editing stays off: saving it would
        // overwrite the stored layout the user could not load.
        console.error(err);
        setLayoutFailed(true);
        const l = normalizeLayout(undefined);
        saved.current = l;
        setLayout(l);
      });
  }, []);

  const finish = async () => {
    setEditing(false);
    if (layout) await persist(layout);
  };

  const persist = async (next: LayoutItem[]) => {
    setLayout(next);
    setSaveError(false);
    // "Anpassen" stays disabled until the save settles, so a rollback can
    // never discard edits made after this point.
    setSaving(true);
    try {
      await saveLayout(next);
      saved.current = next;
    } catch (err) {
      console.error(err);
      // Roll back to what the database holds, so the screen never lies.
      setLayout(saved.current);
      setSaveError(true);
    } finally {
      setSaving(false);
    }
  };

  const sensors = useSensors(
    // Touch drags start on a short hold, like the iOS home screen, so a swipe
    // still scrolls the page while editing.
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!layout || !over || active.id === over.id) return;
    const from = layout.findIndex((i) => i.id === active.id);
    const to = layout.findIndex((i) => i.id === over.id);
    setLayout(arrayMove(layout, from, to));
  };

  const state = (source: DataSource) =>
    loading ? ("loading" as const) : failed.has(source) ? ("error" as const) : ("ready" as const);
  const props: Omit<WidgetProps, "size"> = {
    editing,
    data,
    state,
    reload: () => void reload(),
    toggleTodo,
    todoError,
  };
  const name = data.name;
  const hidden = layout ? hiddenWidgets(layout) : [];
  const picked = WIDGET_PROVIDERS.find((p) => p.id === provider);
  const shownInSheet = picked
    ? hidden.filter((id) => (picked.widgets as readonly WidgetId[]).includes(id))
    : [];

  return (
    <div className={cn("pb-6", editing && "editing")}>
      <header className="flex items-end justify-between gap-3 px-5 pt-12 pb-6">
        <div className="min-w-0">
          <p className="mb-1.5 text-[13px] font-medium text-[var(--mute)]">
            {new Date().toLocaleDateString("de-DE", {
              weekday: "long",
              day: "numeric",
              month: "long",
            })}
          </p>
          <h1 className="text-[30px] leading-none font-black tracking-[-0.03em] [font-stretch:125%]">
            {greeting(new Date().getHours())}
            {name && (
              <>
                ,<br />
                <span className="block truncate">{name}</span>
              </>
            )}
          </h1>
        </div>
        <div className="flex flex-none gap-2">
          {editing ? (
            <GlassButton className="px-4" onClick={() => void finish()}>
              <Check className="h-[18px] w-[18px]" strokeWidth={2.2} aria-hidden />
              <span>Fertig</span>
            </GlassButton>
          ) : (
            <>
              <GlassButton
                className="px-4"
                onClick={() => setEditing(true)}
                disabled={!layout || layoutFailed || saving}
              >
                <SlidersHorizontal className="h-[18px] w-[18px]" strokeWidth={2} aria-hidden />
                <span>Anpassen</span>
              </GlassButton>
              <GlassButton
                aria-label="Widget hinzufügen"
                disabled={!layout || layoutFailed || saving || hidden.length === 0}
                onClick={() => openAdd(true)}
              >
                <Plus className="h-[22px] w-[22px]" strokeWidth={2.2} aria-hidden />
              </GlassButton>
            </>
          )}
        </div>
      </header>

      {(saveError || layoutFailed) && (
        <p role="alert" className="mx-4 mb-3 text-[13px] font-semibold text-red-300">
          {saveError
            ? "Anordnung konnte nicht gespeichert werden. Bitte später noch einmal."
            : "Gespeicherte Anordnung nicht erreichbar, Standard wird gezeigt. Anpassen geht nach dem Neuladen wieder."}
        </p>
      )}

      {layout && (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={onDragEnd}
          accessibility={{ screenReaderInstructions, announcements }}
        >
          <SortableContext items={layout.map((i) => i.id)} strategy={rectSortingStrategy}>
            {/* Container units size the rows: one cell is as tall as a small
                widget is wide / 0.88, so large = 2x2 like on iOS. */}
            <div className="@container px-4">
              <div className="w-grid grid grid-cols-2 gap-3">
                {layout.map((item) => (
                  <Slot
                    key={item.id}
                    item={item}
                    editing={editing}
                    // Functional updates: two quick changes in one frame must not
                    // overwrite each other with a stale layout.
                    onRemove={() => setLayout((l) => l && l.filter((i) => i.id !== item.id))}
                    onResize={(size) =>
                      setLayout((l) => l && l.map((i) => (i.id === item.id ? { ...i, size } : i)))
                    }
                    onLongPress={() => {
                      if (layoutFailed || saving) return false;
                      setEditing(true);
                      return true;
                    }}
                  >
                    <WidgetView id={item.id} {...props} size={item.size} />
                  </Slot>
                ))}
              </div>
              {editing && (
                <button
                  type="button"
                  onClick={() => openAdd(true)}
                  disabled={hidden.length === 0}
                  className="mt-3 w-full flex h-[72px] items-center justify-center gap-2 rounded-[30px] border-[1.5px] border-dashed border-ink/30 text-[15px] font-semibold text-[var(--mute)] disabled:opacity-40"
                >
                  <Plus className="h-[18px] w-[18px]" aria-hidden />
                  {hidden.length === 0 ? "Alle Widgets sind da" : "Widget hinzufügen"}
                </button>
              )}
              {!editing && layout.length === 0 && (
                <button
                  type="button"
                  onClick={() => setEditing(true)}
                  className="mt-3 w-full rounded-[30px] border-[1.5px] border-dashed border-ink/30 px-6 py-12 text-center text-[15px] font-semibold text-[var(--mute)]"
                >
                  Keine Widgets. Tippe auf Anpassen, um welche hinzuzufügen.
                </button>
              )}
            </div>
          </SortableContext>
        </DndContext>
      )}

      <Dialog open={adding} onOpenChange={openAdd}>
        {/* Full-width sheet with the home grid's own side padding, so the
            previews are exactly as wide as on the home screen (on phones). */}
        <DialogContent className="max-h-[90dvh] gap-3 rounded-t-[38px] px-4 sm:max-w-[430px]">
          {picked ? (
            <>
              <button
                ref={backRef}
                type="button"
                aria-label="Zurück zu Anbietern"
                onClick={() => setProvider(null)}
                className="-mt-2 -ml-1 flex h-11 items-center gap-0.5 self-start justify-self-start rounded-full pr-3 text-[15px] font-semibold text-[var(--tb-active)] focus-visible:outline-2 focus-visible:outline-[var(--tb-active)]"
              >
                <ChevronLeft className="h-5 w-5" aria-hidden />
                Anbieter
              </button>
              <DialogTitle className="px-2">{picked.name}</DialogTitle>
              <DialogDescription className="px-2 text-[13px] text-[var(--mute)]">
                {shownInSheet.length
                  ? "Antippen fügt es unten auf der Startseite an."
                  : "Alle Widgets dieses Anbieters sind schon auf der Startseite."}
              </DialogDescription>
              <div className="@container">
                <ul className="grid grid-flow-row-dense grid-cols-2 gap-x-3 gap-y-5 pt-2">
                  {shownInSheet.map((id: WidgetId) => {
                    const size = WIDGET_SIZES[id][0];
                    // The provider is the sheet title already; drop "(Garmin)".
                    const [title] = WIDGETS[id].name.split(/ \((.*)\)$/);
                    return (
                      <li key={id} className={cn("relative", size !== "s" && "col-span-2")}>
                        {/* Live preview with today's data; inert so its links and
                          buttons can't be reached, the button below covers it. */}
                        <div
                          inert
                          aria-hidden="true"
                          className={cn("w-preview", `w-preview--${size}`)}
                        >
                          <WidgetView id={id} {...props} editing={false} size={size} />
                        </div>
                        <p
                          aria-hidden="true"
                          className="mt-2 text-center text-[15px] leading-tight font-bold"
                        >
                          {title}
                        </p>
                        <p
                          aria-hidden="true"
                          className="text-center text-[13px] text-[var(--mute)]"
                        >
                          {SIZE_NAMES[size]}
                        </p>
                        <button
                          type="button"
                          aria-label={`${WIDGETS[id].name} hinzufügen`}
                          className="absolute inset-0 rounded-[30px] focus-visible:outline-2 focus-visible:outline-[var(--tb-active)]"
                          onClick={() => {
                            if (!layout) return;
                            const next = [...layout, { id, size }];
                            openAdd(false);
                            // In edit mode "Fertig" saves; the header "+" saves right away,
                            // or leaving the page would silently drop the new widget.
                            if (editing) setLayout(next);
                            else void persist(next);
                          }}
                        />
                      </li>
                    );
                  })}
                </ul>
              </div>
            </>
          ) : (
            <>
              <DialogTitle className="px-2">Widget hinzufügen</DialogTitle>
              <DialogDescription className="px-2 text-[13px] text-[var(--mute)]">
                Woher sollen die Daten kommen?
              </DialogDescription>
              <ul className="flex flex-col">
                {WIDGET_PROVIDERS.map((p) => {
                  const look = PROVIDER_LOOK[p.id];
                  const open = p.widgets.filter((id) => hidden.includes(id)).length;
                  const connected = p.widgets.length > 0;
                  const Icon = look.icon;
                  return (
                    <li key={p.id}>
                      <button
                        ref={(el) => {
                          providerRows.current[p.id] = el;
                        }}
                        type="button"
                        disabled={!connected}
                        onClick={() => setProvider(p.id)}
                        className="flex min-h-[72px] w-full items-center gap-4 rounded-[20px] px-2 text-left focus-visible:outline-2 focus-visible:outline-[var(--tb-active)] active:bg-ink/5 disabled:active:bg-transparent"
                      >
                        {look.image ? (
                          <span
                            className={cn(
                              "grid h-[52px] w-[52px] flex-none place-items-center rounded-[14px] bg-white ring-1 ring-ink/10",
                              !connected && "opacity-50",
                            )}
                          >
                            <img
                              src={look.image}
                              alt=""
                              className={
                                look.fullBleed ? "h-full w-full rounded-[14px]" : "h-9 w-9"
                              }
                            />
                          </span>
                        ) : look.logo ? (
                          // Brand logo on a white tile, like an app icon.
                          <span
                            className={cn(
                              "grid h-[52px] w-[52px] flex-none place-items-center rounded-[14px] bg-white ring-1 ring-ink/10",
                              !connected && "opacity-50",
                            )}
                          >
                            <svg
                              viewBox="0 0 24 24"
                              className={look.wordmark ? "h-[46px] w-[46px]" : "h-7 w-7"}
                              fill={`#${look.logo.hex}`}
                              aria-hidden="true"
                            >
                              <path d={look.logo.path} />
                            </svg>
                          </span>
                        ) : (
                          <span
                            className={cn(
                              "grid h-[52px] w-[52px] flex-none place-items-center rounded-[14px] text-white",
                              connected
                                ? `w-${look.color} bg-[var(--rim)]`
                                : "bg-ink/10 text-ink/50",
                            )}
                          >
                            <Icon className="h-6 w-6" strokeWidth={2.2} aria-hidden />
                          </span>
                        )}
                        <span className="min-w-0 flex-1">
                          <span
                            className={cn(
                              "block text-[17px] leading-tight font-bold",
                              !connected && "text-ink/55",
                            )}
                          >
                            {p.name}
                          </span>
                          <span className="block text-[13px] text-[var(--mute)]">
                            {!connected
                              ? "Noch nicht verbunden"
                              : open === 0
                                ? "Alle Widgets sind da"
                                : open === 1
                                  ? "1 Widget verfügbar"
                                  : `${open} Widgets verfügbar`}
                          </span>
                        </span>
                        {connected && (
                          <ChevronRight className="h-5 w-5 flex-none text-ink/40" aria-hidden />
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

// German screen-reader texts with widget names instead of dnd-kit's English
// defaults, which read out raw ids.
const widgetName = (id: UniqueIdentifier) => WIDGETS[id as WidgetId]?.name ?? String(id);
const screenReaderInstructions = {
  draggable:
    "Leertaste oder Enter hebt das Widget an. Pfeiltasten verschieben es, Leertaste oder Enter legt es ab, Escape bricht ab.",
};
const announcements: Announcements = {
  onDragStart: ({ active }) => `${widgetName(active.id)} angehoben.`,
  onDragOver: ({ active, over }) =>
    over
      ? `${widgetName(active.id)} über ${widgetName(over.id)}.`
      : `${widgetName(active.id)} außerhalb.`,
  onDragEnd: ({ active, over }) =>
    over
      ? `${widgetName(active.id)} abgelegt bei ${widgetName(over.id)}.`
      : `${widgetName(active.id)} abgelegt.`,
  onDragCancel: ({ active }) => `Verschieben von ${widgetName(active.id)} abgebrochen.`,
};

function WidgetView({ id, ...props }: WidgetProps & { id: WidgetId }) {
  const Component = WIDGETS[id].Component;
  return <Component {...props} />;
}

// Icon and tile colour per provider, borrowed from the widget palette.
// Official monochrome logos from simple-icons (CC0) where it has the brand.
const PROVIDER_LOOK: Record<
  ProviderId,
  {
    icon: LucideIcon;
    color: WidgetColor;
    logo?: { path: string; hex: string };
    /** Brand artwork supplied as a file, shown unmodified as the brand requires. */
    image?: string;
    /** The image is a whole app icon and fills the tile. */
    fullBleed?: boolean;
    /** Wordmarks are wide and thin in their square viewBox; draw them larger. */
    wordmark?: boolean;
  }
> = {
  // Our own app icon, full-bleed like on the home screen.
  app: { icon: Activity, color: "red", image: appIcon, fullBleed: true },
  garmin: { icon: Watch, color: "teal", logo: siGarmin, wordmark: true },
  // Apple allows its Health icon only as Apple's own artwork and only once the
  // app really works with Apple Health, and forbids the Apple logo; until the
  // integration exists this stays a neutral placeholder.
  "apple-health": { icon: Heart, color: "rose" },
  // Official icon from Google's Health Connect UI guidelines (developer.android.com),
  // which ask for a white or light background.
  "health-connect": { icon: HeartPulse, color: "blue", image: healthConnectLogo },
  oura: { icon: CircleDot, color: "slate" },
  // WHOOP's "Puck" mark, from WHOOP's own logo pack (their guidelines name
  // it for app-icon use).
  whoop: { icon: Activity, color: "slate", image: whoopPuck },
  polar: { icon: Watch, color: "slate" },
};

const SIZE_NAMES: Record<WidgetSize, string> = { s: "Klein", m: "Mittel", l: "Groß" };

function Slot({
  item,
  editing,
  onRemove,
  onResize,
  onLongPress,
  children,
}: {
  item: LayoutItem;
  editing: boolean;
  onRemove: () => void;
  onResize: (size: WidgetSize) => void;
  onLongPress: () => boolean;
  children: React.ReactNode;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: item.id,
    disabled: !editing,
  });
  const name = WIDGETS[item.id].name;
  const nodeRef = useRef<HTMLDivElement | null>(null);
  const [resizing, setResizing] = useState(false);

  // iOS: holding a widget starts the wiggle mode. The click that ends the
  // hold must not also open the widget's page.
  const press = useRef<{ timer: number; x: number; y: number } | null>(null);
  const swallowClick = useRef(false);
  const cancelPress = () => {
    if (press.current) window.clearTimeout(press.current.timer);
    press.current = null;
  };
  const longPressHandlers = editing
    ? {}
    : {
        onPointerDown: (e: React.PointerEvent) => {
          if (e.button !== 0) return;
          const { clientX: x, clientY: y } = e;
          cancelPress();
          press.current = {
            x,
            y,
            timer: window.setTimeout(() => {
              press.current = null;
              navigator.vibrate?.(10);
              // Only swallow the click if the hold really started edit mode.
              swallowClick.current = onLongPress();
            }, 500),
          };
        },
        onPointerMove: (e: React.PointerEvent) => {
          const p = press.current;
          if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 8) cancelPress();
        },
        onPointerUp: cancelPress,
        onPointerCancel: cancelPress,
      };

  // Drag the corner to resize: the widget snaps live to the allowed size
  // closest to the finger. A plain tap still cycles sizes (and Enter does).
  const drag = useRef<{
    x: number;
    y: number;
    w: number;
    h: number;
    dir: number;
    moved: boolean;
  } | null>(null);
  // Set after a real drag so the click the browser may fire afterwards does
  // not also cycle the size; cleared on a timer since touch often sends none.
  const suppressClick = useRef(false);
  const cell = () => {
    const grid = nodeRef.current!.parentElement!;
    const cs = getComputedStyle(grid);
    const gap = parseFloat(cs.columnGap) || 0;
    return { w: (grid.clientWidth - gap) / 2, h: parseFloat(cs.gridAutoRows) || 0, gap };
  };
  const endDrag = () => {
    drag.current = null;
    setResizing(false);
  };
  const resizeHandlers = {
    // dnd-kit listens to mouse/touch down on the slot; keep those away from it.
    onMouseDown: (e: React.MouseEvent) => e.stopPropagation(),
    onTouchStart: (e: React.TouchEvent) => e.stopPropagation(),
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      const rect = nodeRef.current!.getBoundingClientRect();
      e.currentTarget.setPointerCapture(e.pointerId);
      const grid = nodeRef.current!.parentElement!.getBoundingClientRect();
      // A small widget in the right column can only grow to the left, so a
      // drag to the left has to count as growing.
      const rightColumn = rect.left > grid.left + grid.width / 2;
      drag.current = {
        x: e.clientX,
        y: e.clientY,
        w: rect.width,
        h: rect.height,
        dir: rightColumn ? -1 : 1,
        moved: false,
      };
    },
    onPointerMove: (e: React.PointerEvent) => {
      const d = drag.current;
      if (!d) return;
      const dx = e.clientX - d.x;
      const dy = e.clientY - d.y;
      if (!d.moved && Math.hypot(dx, dy) < 6) return;
      if (!d.moved) setResizing(true);
      d.moved = true;
      const size = sizeForDrag(item, d.w + d.dir * dx, d.h + dy, cell());
      if (size !== item.size) onResize(size);
    },
    onPointerUp: () => {
      if (drag.current?.moved) {
        suppressClick.current = true;
        window.setTimeout(() => (suppressClick.current = false), 350);
      }
      endDrag();
    },
    onPointerCancel: endDrag,
    onLostPointerCapture: endDrag,
    // Tap, Enter/Space and VoiceOver all land here.
    onClick: () => {
      if (suppressClick.current) {
        suppressClick.current = false;
        return;
      }
      onResize(nextSize(item));
    },
  };

  return (
    <div
      ref={(node) => {
        nodeRef.current = node;
        setNodeRef(node);
        // Only the slot itself starts a keyboard drag; Enter/Space on the
        // remove and size badges must stay a click.
        setActivatorNodeRef(node);
      }}
      data-size={item.size}
      className={cn("w-slot", isDragging && "dragging", resizing && "resizing")}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      // A fresh touch never inherits a swallow from an earlier hold that
      // ended without a click (iOS often sends none after a long press).
      onPointerDownCapture={() => (swallowClick.current = false)}
      onClickCapture={(e) => {
        if (!swallowClick.current) return;
        swallowClick.current = false;
        e.preventDefault();
        e.stopPropagation();
      }}
      {...longPressHandlers}
      {...(editing
        ? {
            ...attributes,
            ...listeners,
            "aria-roledescription": "verschiebbares Widget",
            "aria-label": name,
          }
        : {})}
    >
      {children}
      {editing && (
        <>
          <button
            type="button"
            className="ed-badge ed-remove"
            aria-label={`${name} entfernen`}
            onClick={onRemove}
          >
            <Minus className="h-3.5 w-3.5" strokeWidth={3} aria-hidden />
          </button>
          {WIDGET_SIZES[item.id].length > 1 && (
            <button
              type="button"
              className="ed-corner"
              aria-label={`${name}: Größe ändern, aktuell ${SIZE_NAMES[item.size].toLowerCase()}`}
              {...resizeHandlers}
            >
              <svg viewBox="0 0 24 24" className="h-6 w-6" aria-hidden>
                <path
                  d="M20 6v6a8 8 0 0 1-8 8H6"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                />
              </svg>
            </button>
          )}
        </>
      )}
    </div>
  );
}
