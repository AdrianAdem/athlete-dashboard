import { useState, useEffect, useRef } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { Home, Dumbbell, Flame, HeartPulse, User } from "lucide-react";
import { cn } from "@/lib/utils";
import { useWorkout } from "@/lib/workout-context";
import { GlassTabBar } from "@/components/glass/glass-tab-bar";
import { NativeTabBar, nativeTabBarAvailable } from "@/lib/native-tab-bar";

// Order and paths must match MainViewController.swift (native bar items).
const tabs = [
  { path: "/", label: "Home", icon: Home },
  { path: "/sport", label: "Sport", icon: Dumbbell },
  { path: "/ernaehrung", label: "Ernährung", icon: Flame },
  { path: "/ausdauer", label: "Ausdauer", icon: HeartPulse },
  { path: "/profil", label: "Profil", icon: User },
];

export function Layout() {
  const location = useLocation();
  const navigate = useNavigate();
  const { workoutActive } = useWorkout();
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const [native, setNative] = useState(false);

  // Full-screen sessions own the bottom edge: their controls sit where the nav
  // would be, and one mis-tap on a tab used to unmount the page and throw away
  // a running GPS recording.
  const immersive =
    location.pathname === "/ausdauer/training" ||
    (workoutActive && location.pathname === "/sport/loggen");

  // iOS Safari: position:fixed elements detach from the bottom while the
  // on-screen keyboard shrinks the visual viewport and often stay stuck
  // mid-screen after it closes. Hide the nav while the keyboard is up;
  // the mount/unmount also forces a repaint that un-sticks it.
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const onResize = () => setKeyboardOpen(window.innerHeight - vv.height > 150);
    vv.addEventListener("resize", onResize);
    return () => vv.removeEventListener("resize", onResize);
  }, []);

  const activeIndex = Math.max(
    0,
    tabs.findIndex((t) =>
      t.path === "/"
        ? location.pathname === "/"
        : // Settings is reached from the profile, so it keeps that tab lit.
          location.pathname.startsWith(t.path) ||
          (t.path === "/profil" && location.pathname.startsWith("/einstellungen")),
    ),
  );
  const hidden = keyboardOpen || immersive;

  // iOS 26: the system draws the tab bar. Taps arrive as events; navigate is
  // kept in a ref so the listener registers once.
  const navigateRef = useRef(navigate);
  useEffect(() => {
    navigateRef.current = navigate;
  });
  useEffect(() => {
    let cancelled = false;
    let available = false;
    let handle: { remove: () => Promise<void> } | undefined;
    void nativeTabBarAvailable().then(async (ok) => {
      if (cancelled || !ok) return;
      available = true;
      setNative(true);
      handle = await NativeTabBar.addListener("tabSelected", ({ index }) => {
        const tab = tabs[index];
        if (tab) navigateRef.current(tab.path);
      });
      // Unmounted while the listener was being added: drop it right away.
      if (cancelled) void handle.remove();
    });
    return () => {
      cancelled = true;
      void handle?.remove();
      // The native bar starts hidden and must disappear again when the layout
      // goes away (sign-out), or it would float over the login page.
      if (available) void NativeTabBar.setHidden({ hidden: true });
    };
  }, []);
  useEffect(() => {
    if (native) void NativeTabBar.setSelected({ index: activeIndex });
  }, [native, activeIndex]);
  useEffect(() => {
    if (native) void NativeTabBar.setHidden({ hidden });
  }, [native, hidden]);

  return (
    <div className="flex min-h-screen flex-col bg-background pt-[env(safe-area-inset-top,0px)]">
      <main className={cn("flex-1 overflow-y-auto", !immersive && "pb-28")}>
        <Outlet />
      </main>

      {!native && (
        <GlassTabBar
          tabs={tabs}
          active={activeIndex}
          hidden={hidden}
          onSelect={(i) => navigate(tabs[i].path)}
        />
      )}
    </div>
  );
}
