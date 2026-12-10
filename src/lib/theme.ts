import { useSyncExternalStore } from "react";
import { NativeTabBar } from "./native-tab-bar";
import { isNative } from "./platform";

export type ThemePref = "system" | "light" | "dark";

// localStorage, not Preferences: the inline script in index.html must read it
// synchronously before first paint. Losing it (WKWebView storage pressure)
// only falls back to "system", which is harmless.
const KEY = "athlete-theme";
const media = window.matchMedia("(prefers-color-scheme: dark)");

export function getThemePref(): ThemePref {
  const v = localStorage.getItem(KEY);
  return v === "light" || v === "dark" ? v : "system";
}

function resolved(pref: ThemePref): "light" | "dark" {
  if (pref !== "system") return pref;
  return media.matches ? "dark" : "light";
}

const listeners = new Set<() => void>();

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

function apply() {
  const pref = getThemePref();
  const mode = resolved(pref);
  document.documentElement.dataset.theme = mode;
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", mode === "dark" ? "#0c0b0a" : "#f4f2ee");
  // The native side follows the preference, not the resolved mode: "system"
  // lets iOS keep switching the tab bar, status bar and keyboard on its own.
  if (isNative) {
    NativeTabBar.setAppearance({ style: pref }).catch((err: unknown) =>
      console.error("setAppearance failed", err),
    );
  }
  listeners.forEach((l) => l());
}

export function setThemePref(pref: ThemePref) {
  if (pref === "system") localStorage.removeItem(KEY);
  else localStorage.setItem(KEY, pref);
  apply();
}

/** Call once at startup; keeps "system" in step with the OS setting. */
export function initTheme() {
  apply();
  media.addEventListener("change", () => {
    if (getThemePref() === "system") apply();
  });
}

export function useThemePref(): ThemePref {
  return useSyncExternalStore(subscribe, getThemePref);
}

function getResolved(): "light" | "dark" {
  return document.documentElement.dataset.theme === "light" ? "light" : "dark";
}

export function useResolvedTheme(): "light" | "dark" {
  return useSyncExternalStore(subscribe, getResolved);
}

/** Recharts and inline SVG take colours as attributes, not CSS, so they get
 *  plain values per theme from here instead of Tailwind classes. */
export function useChartColors() {
  const dark = useResolvedTheme() === "dark";
  return dark
    ? {
        grid: "rgba(255,255,255,0.08)",
        axis: "rgba(244,244,246,0.56)",
        axisLine: "rgba(255,255,255,0.12)",
        track: "rgba(255,255,255,0.1)",
        ink: "#ffffff",
        marker: "#ffe14d",
        tooltip: {
          background: "rgba(28,27,30,0.92)",
          color: "#f4f4f6",
          shadow: "inset 0 0 0 0.75px rgba(255,255,255,0.14)",
        },
      }
    : {
        grid: "rgba(20,19,18,0.08)",
        axis: "rgba(20,19,18,0.6)",
        axisLine: "rgba(20,19,18,0.14)",
        track: "rgba(20,19,18,0.08)",
        ink: "#141312",
        marker: "#b8860b",
        tooltip: {
          background: "rgba(255,255,255,0.96)",
          color: "#141312",
          shadow: "inset 0 0 0 0.75px rgba(20,19,18,0.12), 0 6px 18px rgba(20,19,18,0.12)",
        },
      };
}
