import { useRef, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { RotateCw } from "lucide-react";
import { cn } from "@/lib/utils";
import { useSquircle } from "@/lib/squircle";

export type WidgetColor =
  | "red"
  | "blue"
  | "yellow"
  | "green"
  | "violet"
  | "teal"
  | "orange"
  | "slate"
  | "rose"
  | "cyan"
  | "indigo"
  | "amber"
  | "lime";
export type WidgetState = "ready" | "loading" | "error";

const RADIUS = 30;

/**
 * Shared body of every home widget: plate colour, glow, grain, squircle
 * corners, title and footer. `to` makes the whole card open its page, unless
 * the widget has controls of its own (`controls`), then only the title does.
 */
export function WidgetCard({
  color,
  title,
  sub,
  state = "ready",
  to,
  controls,
  editing,
  onRetry,
  foot,
  children,
}: {
  color: WidgetColor;
  title: string;
  sub?: string;
  state?: WidgetState;
  to?: string;
  controls?: boolean;
  editing?: boolean;
  onRetry?: () => void;
  foot?: ReactNode;
  children?: ReactNode;
}) {
  const ref = useRef<HTMLElement>(null);
  useSquircle(ref, RADIUS);
  const navigate = useNavigate();
  const open = to && !editing ? () => navigate(to) : undefined;

  const heading = (
    <span className="w-title">
      {title}
      {sub && <small>{sub}</small>}
    </span>
  );

  const body =
    state === "loading" ? (
      <div className="w-mid" aria-hidden="true" />
    ) : state === "error" ? (
      <div className="w-mid items-start! justify-end! gap-2!">
        <p className="text-[13px] font-semibold text-white/80">Konnte nicht geladen werden.</p>
        {onRetry && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onRetry();
            }}
            className="inline-flex h-11 items-center gap-2 rounded-full bg-white/15 px-4 text-[13px] font-semibold"
          >
            <RotateCw className="h-4 w-4" aria-hidden />
            Erneut laden
          </button>
        )}
      </div>
    ) : (
      <>
        {children}
        {foot && <div className="w-foot">{foot}</div>}
      </>
    );

  const whole = !!open && !controls && state === "ready";
  return (
    <section
      ref={ref}
      aria-label={title}
      aria-busy={state === "loading" || undefined}
      className={cn(
        "w",
        `w-${color}`,
        state === "loading" && "w-skeleton",
        whole && "cursor-pointer",
      )}
      onClick={whole ? open : undefined}
      onKeyDown={
        whole
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                open?.();
              }
            }
          : undefined
      }
      role={whole ? "link" : undefined}
      tabIndex={whole && !editing ? 0 : undefined}
    >
      <span className="w-grain" aria-hidden="true" />
      {open && !whole ? (
        <button type="button" onClick={open} className="self-start text-left">
          {heading}
        </button>
      ) : (
        heading
      )}
      {body}
    </section>
  );
}
