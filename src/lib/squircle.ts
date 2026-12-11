import { useLayoutEffect, type RefObject } from "react";

// Apple's "continuous" corner, as UIKit draws it for roundedRect(cornerRadius:)
// since iOS 7: the curve starts 1.52866483 × r before the corner and eases into
// it with three cubic segments, so there is no visible kink where the straight
// edge meets the arc. Points are the PaintCode reconstruction of that path, for
// the top-right corner, as offsets (along the incoming edge, into the corner)
// in units of r.
const K = 1.52866483;
const CORNER: [number, number][] = [
  [K, 0],
  [1.08849296, 0],
  [0.86840694, 0.02035726],
  [0.63149399, 0.074911],
  [0.37282392, 0.16905899],
  [0.16905899, 0.37282392],
  [0.074911, 0.63149399],
  [0.02035726, 0.86840694],
  [0, 1.08849296],
  [0, K],
];

const f = (n: number) => Number(n.toFixed(2));

/**
 * SVG path of a w × h rectangle with continuous (squircle) corners of radius r.
 * A radius too large for the box falls back to a capsule, which is also what
 * iOS does for full-height rounding.
 */
export function squirclePath(w: number, h: number, r: number): string {
  if (w <= 0 || h <= 0) return "";
  const short = Math.min(w, h);
  if (r * K * 2 > short) {
    // Capsule: circular ends along the short side.
    const c = short / 2;
    return w >= h
      ? `M${f(c)} 0H${f(w - c)}A${f(c)} ${f(c)} 0 0 1 ${f(w - c)} ${f(h)}H${f(c)}A${f(c)} ${f(c)} 0 0 1 ${f(c)} 0Z`
      : `M0 ${f(c)}A${f(c)} ${f(c)} 0 0 1 ${f(w)} ${f(c)}V${f(h - c)}A${f(c)} ${f(c)} 0 0 1 0 ${f(h - c)}Z`;
  }
  // One corner per side, each mapping (along, across) into absolute x/y.
  const corners: ((u: number, v: number) => [number, number])[] = [
    (u, v) => [w - u * r, v * r], // top right
    (u, v) => [w - v * r, h - u * r], // bottom right
    (u, v) => [u * r, h - v * r], // bottom left
    (u, v) => [v * r, u * r], // top left
  ];
  let d = "";
  corners.forEach((map, i) => {
    const p = CORNER.map(([u, v]) => map(u, v));
    d += `${i === 0 ? "M" : "L"}${f(p[0][0])} ${f(p[0][1])}`;
    for (let s = 1; s < p.length; s += 3) {
      d += `C${f(p[s][0])} ${f(p[s][1])} ${f(p[s + 1][0])} ${f(p[s + 1][1])} ${f(p[s + 2][0])} ${f(p[s + 2][1])}`;
    }
  });
  return `${d}Z`;
}

/**
 * Clips the element to a squircle of radius r and keeps it in step with its
 * size. CSS border-radius stays on the element as the shape before the first
 * measurement, so there is no flash of square corners.
 */
export function useSquircle(ref: RefObject<HTMLElement | null>, r: number) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const apply = () => {
      const path = squirclePath(el.offsetWidth, el.offsetHeight, r);
      el.style.clipPath = path ? `path("${path}")` : "";
    };
    apply();
    const ro = new ResizeObserver(apply);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref, r]);
}
