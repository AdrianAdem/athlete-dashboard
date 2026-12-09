import { layoutDots } from "./dot-matrix-glyphs";

/**
 * Numeral drawn as LED-style dots. "pill" dots are short rounded bars, which
 * read as a segment display; "round" dots read as beads.
 */
export function DotMatrix({
  text,
  dot = 5,
  gap = 1.8,
  shape = "pill",
  label,
}: {
  text: string;
  dot?: number;
  gap?: number;
  shape?: "pill" | "round";
  /** Spoken text; defaults to `text`. */
  label?: string;
}) {
  const { width, height, dots } = layoutDots(text, dot, gap);
  return (
    <svg
      className="block overflow-visible"
      role="img"
      aria-label={label ?? text}
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
    >
      {dots.map(({ x, y }) =>
        shape === "pill" ? (
          <rect
            key={`${x}-${y}`}
            x={x}
            y={y + dot * 0.15}
            width={dot}
            height={dot * 0.7}
            rx={dot * 0.35}
            fill="currentColor"
          />
        ) : (
          <circle
            key={`${x}-${y}`}
            cx={x + dot / 2}
            cy={y + dot / 2}
            r={dot / 2}
            fill="currentColor"
          />
        ),
      )}
    </svg>
  );
}
