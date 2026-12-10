import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Neutral glass surface for page content; the coloured plates stay for heroes. */
export function GlassPanel({
  title,
  action,
  className,
  children,
  ...props
}: HTMLAttributes<HTMLElement> & { title?: ReactNode; action?: ReactNode }) {
  return (
    <section className={cn("panel", className)} {...props}>
      {(title || action) && (
        <div className="mb-3 flex items-center justify-between gap-3">
          {title && <h2 className="text-[15px] font-bold tracking-[-0.01em]">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}
