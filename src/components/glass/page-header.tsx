import type { ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronLeft } from "lucide-react";
import { GlassButton } from "./glass-button";

/**
 * The page head every screen shares with Home: a small kicker line, a heavy
 * Archivo headline and glass actions on the right. `back` adds a round glass
 * back button for sub pages (a path, or true for history back).
 */
export function PageHeader({
  title,
  kicker,
  back,
  actions,
}: {
  title: ReactNode;
  kicker?: ReactNode;
  back?: string | true;
  actions?: ReactNode;
}) {
  const navigate = useNavigate();
  return (
    <header className="px-5 pt-[max(env(safe-area-inset-top),20px)] pb-5">
      {(back || actions) && (
        <div className="mb-4 flex items-center justify-between gap-2">
          {back ? (
            <GlassButton
              aria-label="Zurück"
              className="w-11"
              onClick={() => (back === true ? navigate(-1) : navigate(back))}
            >
              <ChevronLeft className="h-[22px] w-[22px]" strokeWidth={2.2} aria-hidden />
            </GlassButton>
          ) : (
            <span />
          )}
          {actions && <div className="flex flex-none gap-2">{actions}</div>}
        </div>
      )}
      {kicker && <p className="mb-1.5 text-[13px] font-medium text-[var(--mute)]">{kicker}</p>}
      <h1 className="text-[32px] leading-[0.95] font-black tracking-[-0.03em] [font-stretch:125%]">
        {title}
      </h1>
    </header>
  );
}
