import { DotMatrix } from "./dot-matrix";

export const de = (n: number) => n.toLocaleString("de-DE");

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
