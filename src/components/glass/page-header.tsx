import type { ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronLeft } from "lucide-react";
import { cn } from "@/lib/utils";
import { GlassButton } from "./glass-button";

/**
 * The page head every screen shares with Home: a small kicker line, a heavy
 * Archivo headline and glass actions to its right. `back` adds a round glass
 * back button above the title for sub pages (a path, or true for history back).
 */
export function PageHeader({
  title,
  kicker,
  back,
  actions,
  className,
}: {
  title: ReactNode;
  kicker?: ReactNode;
  back?: string | true;
  actions?: ReactNode;
  className?: string;
}) {
  const navigate = useNavigate();
  return (
    <header className={cn("px-5 pt-12 pb-5", className)}>
      {back && (
        <GlassButton
          aria-label="Zurück"
          className="mb-4 w-11"
          onClick={() => (back === true ? navigate(-1) : navigate(back))}
        >
          <ChevronLeft className="h-[22px] w-[22px]" strokeWidth={2.2} aria-hidden />
        </GlassButton>
      )}
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          {kicker && <p className="mb-1.5 text-[13px] font-medium text-[var(--mute)]">{kicker}</p>}
          <h1 className="text-[32px] leading-[0.95] font-black tracking-[-0.03em] break-words hyphens-auto [font-stretch:125%]">
            {title}
          </h1>
        </div>
        {actions && <div className="flex flex-none gap-2">{actions}</div>}
      </div>
    </header>
  );
}
