import { describe, expect, it } from "vitest";
import { squirclePath } from "./squircle";

const numbers = (d: string) => (d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);

describe("squirclePath", () => {
  it("draws a closed path that stays inside the box", () => {
    const d = squirclePath(170, 194, 30);
    expect(d.startsWith("M")).toBe(true);
    expect(d.endsWith("Z")).toBe(true);
    const n = numbers(d);
    // x and y alternate; every coordinate lies within 0..w / 0..h.
    n.forEach((v, i) => {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(i % 2 === 0 ? 170 : 194);
    });
  });

  it("starts the curve 1.53 × r before the corner, not at r", () => {
    // First point: top edge, where the top-right corner begins.
    const [x, y] = numbers(squirclePath(200, 100, 20));
    expect(x).toBeCloseTo(200 - 1.52866483 * 20, 1);
    expect(y).toBe(0);
  });

  it("becomes a capsule when the radius is too big for the box", () => {
    expect(squirclePath(120, 44, 30)).toContain("A22 22");
    expect(squirclePath(44, 120, 30)).toContain("A22 22");
  });

  it("returns nothing for an unmeasured element", () => {
    expect(squirclePath(0, 100, 20)).toBe("");
  });
});
