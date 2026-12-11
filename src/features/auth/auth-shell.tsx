import type { ReactNode } from "react";
import { TrackMark } from "./brand-marks";

/** Shared backdrop: the app icon's track glows behind the glass controls. */
export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden px-6 pt-[max(env(safe-area-inset-top),48px)] pb-[max(env(safe-area-inset-bottom),24px)]">
      <div aria-hidden className="auth-glow" />
      <TrackMark className="pointer-events-none absolute -top-[10px] left-1/2 w-[118%] max-w-[600px] -translate-x-1/2 opacity-90" />
      <div className="relative mx-auto flex w-full max-w-sm flex-1 flex-col">{children}</div>
    </div>
  );
}
