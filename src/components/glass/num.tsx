import { DotMatrix } from "./dot-matrix";

export const de = (n: number) => n.toLocaleString("de-DE");

/** One decimal with an explicit sign; rounds first so -0.03 shows as ±0,0, not −0,0. */
export const signed = (n: number) => {
  const r = Math.round(n * 10) / 10;
  const abs = Math.abs(r).toLocaleString("de-DE", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
  return `${r > 0 ? "+" : r < 0 ? "−" : "±"}${abs}`;
};

/** Numeral with its unit set small and high, like the references. */
export function Num({
  text,
  unit,
  dot,
  label,
}: {
  text: string;
  unit?: string;
  dot: number;
  label: string;
}) {
  return (
    <div className="w-num">
      <DotMatrix text={text} dot={dot} gap={dot * 0.36} label={label} />
      {unit && <sup aria-hidden="true">{unit}</sup>}
    </div>
  );
}
