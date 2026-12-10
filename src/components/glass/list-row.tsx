import type { ComponentType, ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

/** iOS-style row inside a panel: icon chip, label, value, optional chevron. */
export function ListRow({
  icon: Icon,
  tint,
  label,
  detail,
  value,
  onClick,
  chevron = !!onClick,
  className,
}: {
  icon?: ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  /** Plate colour of the icon chip, e.g. "var(--plate-green)". */
  tint?: string;
  label: ReactNode;
  detail?: ReactNode;
  value?: ReactNode;
  onClick?: () => void;
  chevron?: boolean;
  className?: string;
}) {
  const Tag = onClick ? "button" : "div";
  return (
    <Tag
      type={onClick ? "button" : undefined}
      onClick={onClick}
      className={cn("list-row", onClick && "active:bg-white/5", className)}
    >
      {Icon && (
        <span className="list-row-icon" style={tint ? { background: tint } : undefined}>
          <Icon className="h-[17px] w-[17px]" aria-hidden />
        </span>
      )}
      <span className="min-w-0 flex-1 text-left">
        <span className="block truncate text-[15px] font-semibold">{label}</span>
        {detail && (
          <span className="block truncate text-[12.5px] text-[var(--mute)]">{detail}</span>
        )}
      </span>
      {value !== undefined && (
        <span className="flex-none text-[15px] text-[var(--mute)] tabular-nums">{value}</span>
      )}
      {chevron && <ChevronRight className="h-4 w-4 flex-none text-[var(--mute)]" aria-hidden />}
    </Tag>
  );
}
