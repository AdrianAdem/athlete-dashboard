// 5×7 dot-matrix glyphs for the widget numerals. The zero has no slash: at
// small dot sizes a slashed zero read as an eight.
const GLYPHS: Record<string, string[]> = {
  "0": ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  "2": ["01110", "10001", "00001", "00010", "00100", "01000", "11111"],
  "3": ["11111", "00010", "00100", "00010", "00001", "10001", "01110"],
  "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
  "6": ["00110", "01000", "10000", "11110", "10001", "10001", "01110"],
  "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  "9": ["01110", "10001", "10001", "01111", "00001", "00010", "01100"],
  ".": ["0", "0", "0", "0", "0", "0", "1"],
  ",": ["0", "0", "0", "0", "0", "1", "1"],
  ":": ["0", "0", "1", "0", "0", "1", "0"],
  "-": ["000", "000", "000", "111", "000", "000", "000"],
  "/": ["00001", "00010", "00010", "00100", "01000", "01000", "10000"],
  "%": ["11001", "11010", "00010", "00100", "01000", "01011", "10011"],
  " ": ["00", "00", "00", "00", "00", "00", "00"],
};

export interface DotLayout {
  width: number;
  height: number;
  /** Top-left of each lit dot. */
  dots: { x: number; y: number }[];
}

/**
 * Lays out `text` on a dot grid. `dot` is the dot size and `gap` the space
 * between dots, both in px. Characters without a glyph are skipped, so a stray
 * unit or minus sign never breaks the numeral.
 */
export function layoutDots(text: string, dot: number, gap: number): DotLayout {
  const pitch = dot + gap;
  const dots: { x: number; y: number }[] = [];
  let x = 0;
  for (const ch of text) {
    const g = GLYPHS[ch];
    if (!g) continue;
    g.forEach((row, ry) => {
      [...row].forEach((bit, rx) => {
        if (bit === "1") dots.push({ x: x + rx * pitch, y: ry * pitch });
      });
    });
    x += g[0].length * pitch + pitch; // one empty column between glyphs
  }
  return { width: Math.max(0, x - pitch - gap), height: 7 * pitch - gap, dots };
}

/** German number for the matrix: decimal comma, no thousands separator. */
export function matrixNumber(n: number, decimals = 0): string {
  return n.toFixed(decimals).replace(".", ",");
}
