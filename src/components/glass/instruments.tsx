// One instrument per widget, after the references: a kitchen-scale tick rule,
// a wave, a seven-day scatter, a dotted ring and a bar field. Each carries a
// single yellow marker; everything else stays white at reduced opacity.

export const MARKER = "#FFE14D";
const LINE = "rgba(255,255,255,.55)";
const FAINT = "rgba(255,255,255,.22)";

const clamp01 = (v: number) => Math.min(1, Math.max(0, Number.isFinite(v) ? v : 0));

/** Fine tick scale with one marker at `value` (0..1). */
export function Ticks({
  value,
  count = 61,
  major = 5,
}: {
  value: number;
  count?: number;
  major?: number;
}) {
  const len = 200;
  const height = 18;
  const m = clamp01(value) * len;
  return (
    <svg
      aria-hidden="true"
      className="block w-full [mask-image:linear-gradient(90deg,transparent,#000_18%,#000_82%,transparent)]"
      preserveAspectRatio="none"
      viewBox={`0 -6 ${len} ${height + 6}`}
      height={height + 6}
    >
      {Array.from({ length: count }, (_, i) => {
        const p = (i / (count - 1)) * len;
        const h = i % major === 0 ? height * 0.62 : height * 0.32;
        return (
          <line
            key={i}
            x1={p}
            x2={p}
            y1={height - h}
            y2={height}
            stroke="rgba(255,255,255,.45)"
            strokeWidth={1}
          />
        );
      })}
      <line x1={m} x2={m} y1={0} y2={height} stroke={MARKER} strokeWidth={2.4} />
      <path d={`M${m - 5} -1 L${m + 5} -1 L${m} 5 Z`} fill={MARKER} />
    </svg>
  );
}

/** Two phase-shifted sines; the marker rides at the progress point. */
export function Wave({ value }: { value: number }) {
  const path = (phase: number) =>
    Array.from({ length: 71 }, (_, i) => {
      const y = 15 + Math.sin(i / 6 + phase) * 8 * Math.sin((i / 70) * Math.PI);
      return `${i ? "L" : "M"}${i * 2} ${y.toFixed(2)}`;
    }).join("");
  const mx = clamp01(value) * 140;
  return (
    <svg aria-hidden="true" className="block w-full" viewBox="0 0 140 30" height={30}>
      <path d={path(0)} fill="none" stroke={MARKER} strokeWidth={1.2} />
      <path d={path(Math.PI)} fill="none" stroke={LINE} strokeWidth={1} />
      <line x1={0} x2={140} y1={15} y2={15} stroke={FAINT} />
      <path d={`M${mx - 5} 4 L${mx + 5} 4 L${mx} 11 Z`} fill={MARKER} />
    </svg>
  );
}

/** Daily values as dots around a crosshair; the last one is today. */
export function Trend({ values }: { values: number[] }) {
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const step = values.length > 1 ? 120 / (values.length - 1) : 0;
  return (
    <svg aria-hidden="true" className="block w-full" viewBox="0 0 140 34" height={34}>
      <line x1={0} x2={140} y1={17} y2={17} stroke={FAINT} />
      <line x1={70} x2={70} y1={0} y2={34} stroke={FAINT} />
      {values.map((n, i) => {
        const last = i === values.length - 1;
        const x = values.length > 1 ? 10 + i * step : 70;
        const y = 6 + ((hi - n) / (hi - lo || 1)) * 22;
        return (
          <circle
            key={i}
            cx={x}
            cy={y}
            r={last ? 4.5 : 3}
            fill={last ? MARKER : "rgba(255,255,255,.75)"}
          />
        );
      })}
    </svg>
  );
}

/** Dotted ring with one solid arc per completed item. */
export function Ring({ done, total }: { done: number; total: number }) {
  const r = 42;
  const c = 2 * Math.PI * r;
  const seg = total > 0 ? c / total : c;
  return (
    <svg
      aria-hidden="true"
      className="absolute block aspect-square h-[calc(100%+8px)] max-w-[86%]"
      viewBox="0 0 100 100"
    >
      <circle
        cx={50}
        cy={50}
        r={34}
        fill="none"
        stroke="rgba(255,255,255,.25)"
        strokeDasharray="0.5 4"
        strokeLinecap="round"
      />
      {Array.from({ length: Math.max(total, 1) }, (_, i) => (
        <circle
          key={i}
          cx={50}
          cy={50}
          r={r}
          fill="none"
          stroke={i < done ? MARKER : "rgba(255,255,255,.35)"}
          strokeWidth={i < done ? 2.4 : 1.4}
          strokeDasharray={`${Math.max(seg - 6, 0)} ${c}`}
          strokeDashoffset={-i * seg}
          transform="rotate(-90 50 50)"
          strokeLinecap="round"
        />
      ))}
    </svg>
  );
}

/** Column field like a waveform; the tallest bar marks the value. */
export function Bars({ value }: { value: number }) {
  const n = 35;
  const mi = Math.round(clamp01(value) * (n - 1));
  return (
    <svg aria-hidden="true" className="block w-full" viewBox="0 0 140 34" height={34}>
      {Array.from({ length: n }, (_, i) => {
        const x = 2 + i * 4;
        const h = i === mi ? 32 : 6 + Math.exp(-((i - mi) ** 2) / 40) * 20;
        return (
          <line
            key={i}
            x1={x}
            x2={x}
            y1={17 - h / 2}
            y2={17 + h / 2}
            stroke={i === mi ? MARKER : LINE}
            strokeWidth={i === mi ? 2 : 1}
            strokeLinecap="round"
          />
        );
      })}
    </svg>
  );
}

/**
 * Sleep phases as one segmented line: deep (the marker), light, REM, awake.
 * Segment widths follow the share of the night.
 */
export function Phases({ values }: { values: number[] }) {
  const total = values.reduce((a, b) => a + b, 0) || 1;
  const strokes = [MARKER, LINE, "rgba(255,255,255,.8)", FAINT];
  const widths = values.map((v) => (v / total) * 140);
  const starts = widths.map((_, i) => widths.slice(0, i).reduce((a, b) => a + b, 0));
  return (
    <svg aria-hidden="true" className="block w-full" viewBox="0 0 140 34" height={34}>
      {widths.map((w, i) => (
        <line
          key={i}
          x1={starts[i] + (i ? 1.5 : 0)}
          x2={Math.max(starts[i], starts[i] + w - 1.5)}
          y1={17}
          y2={17}
          stroke={strokes[i] ?? LINE}
          strokeWidth={8}
          strokeLinecap="butt"
        />
      ))}
    </svg>
  );
}
