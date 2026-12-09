import { describe, expect, it } from "vitest";
import { layoutDots, matrixNumber } from "./dot-matrix-glyphs";

describe("layoutDots", () => {
  it("lays out every digit on a 5×7 grid", () => {
    for (const ch of "0123456789") {
      const { width, height, dots } = layoutDots(ch, 4, 1);
      expect(width).toBe(5 * 5 - 1);
      expect(height).toBe(7 * 5 - 1);
      expect(dots.length).toBeGreaterThan(8);
    }
  });

  it("draws a plain zero without the slash", () => {
    const { dots } = layoutDots("0", 1, 0);
    // The centre of the glyph (column 2, row 3) stays dark.
    expect(dots.some((d) => d.x === 2 && d.y === 3)).toBe(false);
  });

  it("puts one empty column between glyphs and keeps punctuation narrow", () => {
    expect(layoutDots("81,4", 1, 0).width).toBe(5 + 1 + 5 + 1 + 1 + 1 + 5);
  });

  it("skips characters without a glyph instead of breaking", () => {
    expect(layoutDots("1a", 2, 1)).toEqual(layoutDots("1", 2, 1));
    expect(layoutDots("", 2, 1).width).toBe(0);
  });
});

describe("matrixNumber", () => {
  it("writes German decimals", () => {
    expect(matrixNumber(81.4, 1)).toBe("81,4");
    expect(matrixNumber(1.84, 1)).toBe("1,8");
    expect(matrixNumber(1640)).toBe("1640");
  });
});
