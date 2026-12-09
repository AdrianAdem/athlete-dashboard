import {
  forwardRef,
  useCallback,
  useRef,
  type ButtonHTMLAttributes,
  type PointerEvent,
} from "react";
import { cn } from "@/lib/utils";

/**
 * Interactive glass (Apple's `.interactive()`): light gathers under the finger
 * while pressed and the shape swells a little. Returns handlers to spread onto
 * any element that has the `lg-touch` class.
 */
export function useInteractiveGlass() {
  const el = useRef<HTMLElement | null>(null);
  const at = (e: PointerEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--lx", `${e.clientX - r.left}px`);
    e.currentTarget.style.setProperty("--ly", `${e.clientY - r.top}px`);
  };
  const end = useCallback(
    (e: PointerEvent<HTMLElement>) => e.currentTarget.classList.remove("touching"),
    [],
  );
  return {
    ref: el,
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      at(e);
      e.currentTarget.classList.add("touching");
    },
    onPointerMove: at,
    onPointerUp: end,
    onPointerCancel: end,
    onPointerLeave: end,
  };
}

/** Neutral glass capsule button for the header actions. */
export const GlassButton = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement>>(
  ({ className, children, ...props }, ref) => {
    const { ref: _ignored, ...touch } = useInteractiveGlass();
    void _ignored;
    return (
      <button ref={ref} className={cn("glass-btn lg-touch", className)} {...touch} {...props}>
        <span className="lg-light" aria-hidden="true" />
        {children}
      </button>
    );
  },
);
GlassButton.displayName = "GlassButton";
