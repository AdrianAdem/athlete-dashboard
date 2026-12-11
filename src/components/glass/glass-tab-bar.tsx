import { useEffect, useLayoutEffect, useRef, type ComponentType } from "react";
import { cn } from "@/lib/utils";
import { useInteractiveGlass } from "./glass-button";

export interface GlassTab {
  label: string;
  icon: ComponentType<{ className?: string; strokeWidth?: number; "aria-hidden"?: boolean }>;
}

// Lens inset from the pill edge; equals its top/bottom inset, so the capsule
// is concentric with the bar.
const INSET = 5;

/**
 * Floating Liquid Glass tab bar, as far as the web allows.
 *
 * The selection capsule is a second copy of the tab row clipped to a capsule
 * (the "lens"). At rest it is a quiet light pill that travels on a spring; on
 * hold or drag it lifts into a magnifying lens with a colour fringe. Moving the
 * copy against the lens keeps the icons aligned, which reads as refraction
 * without SVG backdrop filters (WKWebView has none). Chromium additionally gets
 * real edge refraction through an SVG displacement filter.
 */
export function GlassTabBar({
  tabs,
  active,
  onSelect,
  hidden,
}: {
  tabs: GlassTab[];
  active: number;
  onSelect: (index: number) => void;
  hidden?: boolean;
}) {
  const pillRef = useRef<HTMLDivElement>(null);
  const lensRef = useRef<HTMLDivElement>(null);
  const shiftRef = useRef<HTMLDivElement>(null);
  const zoomRef = useRef<HTMLDivElement>(null);
  const rowRef = useRef<HTMLDivElement>(null);
  const current = useRef(active);
  const dragging = useRef(false);
  const onSelectRef = useRef(onSelect);
  useEffect(() => {
    onSelectRef.current = onSelect;
  });
  const touch = useInteractiveGlass();

  const baseTabs = () => [...(rowRef.current?.children ?? [])] as HTMLElement[];

  const geometry = (i: number) => {
    const pill = pillRef.current!;
    const t = baseTabs()[i];
    // Long labels ("Ernährung") are nearly as wide as their tab; give the
    // capsule breathing room around the text instead of hugging the tab.
    // On narrow screens the extra room is capped so the capsule never covers
    // a neighbour's label.
    const tabs = baseTabs();
    const labelOf = (el?: HTMLElement) => el?.lastElementChild as HTMLElement | undefined;
    const label = labelOf(t);
    const center = t.offsetLeft + t.offsetWidth / 2;
    let half = ((label?.offsetWidth ?? 0) + 28) / 2;
    const prev = labelOf(tabs[i - 1]);
    const next = labelOf(tabs[i + 1]);
    if (prev) half = Math.min(half, center - (prev.offsetLeft + prev.offsetWidth) - 4);
    if (next) half = Math.min(half, next.offsetLeft - 4 - center);
    const w = Math.min(pill.clientWidth - 2 * INSET, Math.max(t.offsetWidth, half * 2));
    const x = Math.min(Math.max(center - w / 2, INSET), pill.clientWidth - INSET - w);
    return { x, w };
  };

  const place = (x: number, w: number) => {
    const lens = lensRef.current!;
    lens.style.width = `${w}px`;
    lens.style.translate = `${x}px 0`;
    shiftRef.current!.style.translate = `${-x}px 0`;
    zoomRef.current!.style.transformOrigin = `${x + w / 2 - INSET}px 50%`;
    // While lifted, the lens draws the tabs under it magnified; the base copies
    // there hide so no icon shows twice (WebKit cannot blur a nested backdrop).
    baseTabs().forEach((t) => {
      const c = t.offsetLeft + t.offsetWidth / 2;
      t.classList.toggle("under", c > x && c < x + w);
    });
  };

  const seat = (i: number, animate: boolean) => {
    const pill = pillRef.current;
    const lens = lensRef.current;
    if (!pill || !lens || !rowRef.current) return;
    pill.style.setProperty("--row-w", `${rowRef.current.offsetWidth}px`);
    const from = current.current;
    current.current = i;
    const { x, w } = geometry(i);
    lens.classList.toggle("animate", animate);
    place(x, w);
    if (animate && from !== i && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      // A short lift while travelling, a touch wider the further it goes.
      const d = Math.abs(i - from);
      lens.animate(
        [
          { scale: "1 1" },
          { scale: `${1.06 + Math.min(0.1, d * 0.03)} 1.08`, offset: 0.35 },
          { scale: "1 1" },
        ],
        { duration: 520, easing: "cubic-bezier(.33,0,.2,1)" },
      );
    }
  };

  // Route changes move the capsule.
  useLayoutEffect(() => {
    seat(active, current.current !== active);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  // Size changes (font load, rotation) re-seat it without animation.
  useLayoutEffect(() => {
    const pill = pillRef.current;
    if (!pill) return;
    const ro = new ResizeObserver(() => seat(current.current, false));
    ro.observe(pill);
    // The capsule is sized from the label text, and a web font swap changes
    // that width without resizing the pill.
    baseTabs().forEach((t) => t.lastElementChild && ro.observe(t.lastElementChild));
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Edge refraction needs SVG filters inside backdrop-filter, which only
  // Chromium renders; WebKit (Safari, the iOS WKWebView) keeps the plain blur.
  useEffect(() => {
    const pill = pillRef.current;
    if (!pill || !("chrome" in window)) return;
    document.documentElement.classList.add("lg-refract");
    const ro = new ResizeObserver(() =>
      refractionFilter("lg-pill", pill.offsetWidth, pill.offsetHeight),
    );
    ro.observe(pill);
    return () => ro.disconnect();
  }, []);

  // Press and drag the lens across the bar; release snaps to the nearest tab.
  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    touch.onPointerDown(e);
    const pill = pillRef.current!;
    // A tap only moves the capsule; it lifts into a lens on hold or drag.
    const hold = window.setTimeout(() => pill.classList.add("pressed"), 180);
    const startX = e.clientX;
    const { x: x0, w } = geometry(current.current);
    dragging.current = false;
    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      if (Math.abs(dx) > 6) dragging.current = true;
      if (!dragging.current) return;
      window.clearTimeout(hold);
      pill.classList.add("pressed");
      lensRef.current!.classList.remove("animate");
      place(Math.min(pill.clientWidth - INSET - w, Math.max(INSET, x0 + dx)), w);
    };
    const up = (ev: PointerEvent) => {
      window.clearTimeout(hold);
      pill.classList.remove("pressed");
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      if (!dragging.current) return;
      const cx = ev.clientX - pill.getBoundingClientRect().left;
      const tabsEls = baseTabs();
      let best = 0;
      tabsEls.forEach((t, k) => {
        const dist = (el: HTMLElement) => Math.abs(el.offsetLeft + el.offsetWidth / 2 - cx);
        if (dist(t) < dist(tabsEls[best])) best = k;
      });
      if (best === current.current) seat(best, true);
      else onSelectRef.current(best);
      // The click that follows a drag must not select again.
      window.setTimeout(() => (dragging.current = false), 0);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };

  const row = (lens: boolean) =>
    tabs.map((t, i) => {
      const Icon = t.icon;
      return lens ? (
        <span key={t.label} className={cn("tb-tab", i === active && "on")}>
          <Icon className="h-[22px] w-[22px]" strokeWidth={1.8} aria-hidden />
          <span>{t.label}</span>
        </span>
      ) : (
        <button
          key={t.label}
          type="button"
          className={cn("tb-tab", i === active && "sel")}
          aria-current={i === active ? "page" : undefined}
          onClick={() => !dragging.current && onSelectRef.current(i)}
        >
          <Icon className="h-[22px] w-[22px]" strokeWidth={1.8} aria-hidden />
          <span>{t.label}</span>
        </button>
      );
    });

  return (
    <>
      <div className={cn("tb-edge", hidden && "hidden")} aria-hidden="true" />
      <nav className={cn("tb", hidden && "hidden")} aria-label="Hauptnavigation">
        <div
          ref={pillRef}
          className="tb-pill lg-touch"
          onPointerDown={onPointerDown}
          onPointerMove={touch.onPointerMove}
          onPointerUp={touch.onPointerUp}
          onPointerCancel={touch.onPointerCancel}
          onPointerLeave={touch.onPointerLeave}
        >
          <span className="lg-light" aria-hidden="true" />
          <div ref={rowRef} className="tb-row">
            {row(false)}
          </div>
          <div ref={lensRef} className="tb-lens" aria-hidden="true">
            <div ref={shiftRef} className="tb-lens-shift">
              <div ref={zoomRef} className="tb-lens-zoom">
                <div className="tb-row tb-row--lens">{row(true)}</div>
              </div>
            </div>
            <div className="tb-lens-fringe" />
          </div>
        </div>
      </nav>
    </>
  );
}

/**
 * Displacement map for a capsule of w × h: pixels inside a rim band are pushed
 * toward the centre, strongest at the very edge, which is how a thick glass
 * edge bends what is behind it. Registered as SVG filter `id`.
 */
function refractionFilter(id: string, width: number, height: number, band = 10, strength = 9) {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const img = ctx.createImageData(w, h);
  const r = h / 2;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const cx = Math.min(Math.max(x, r), w - r);
      const dx = x - cx;
      const dy = y - r;
      const len = Math.hypot(dx, dy) || 1;
      const edge = r - len;
      const k = edge < band ? Math.pow(1 - Math.max(0, edge) / band, 2) : 0;
      const i = (y * w + x) * 4;
      // Sample inward, so the rim shows content pulled in from inside the glass.
      img.data[i] = 128 - (dx / len) * k * 127;
      img.data[i + 1] = 128 - (dy / len) * k * 127;
      img.data[i + 2] = 128;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const NS = "http://www.w3.org/2000/svg";
  let svg = document.getElementById("lg-defs") as SVGSVGElement | null;
  if (!svg) {
    svg = document.createElementNS(NS, "svg");
    svg.id = "lg-defs";
    svg.setAttribute("width", "0");
    svg.setAttribute("height", "0");
    svg.setAttribute("aria-hidden", "true");
    svg.style.position = "absolute";
    document.body.appendChild(svg);
  }
  document.getElementById(id)?.remove();
  const filter = document.createElementNS(NS, "filter");
  filter.id = id;
  for (const [k, v] of Object.entries({
    x: "0",
    y: "0",
    width: "100%",
    height: "100%",
    "color-interpolation-filters": "sRGB",
  })) {
    filter.setAttribute(k, v);
  }
  const image = document.createElementNS(NS, "feImage");
  for (const [k, v] of Object.entries({
    href: canvas.toDataURL(),
    x: "0",
    y: "0",
    width: String(w),
    height: String(h),
    result: "map",
  })) {
    image.setAttribute(k, v);
  }
  const map = document.createElementNS(NS, "feDisplacementMap");
  for (const [k, v] of Object.entries({
    in: "SourceGraphic",
    in2: "map",
    scale: String(strength),
    xChannelSelector: "R",
    yChannelSelector: "G",
  })) {
    map.setAttribute(k, v);
  }
  filter.append(image, map);
  svg.appendChild(filter);
}
