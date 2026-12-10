import { registerPlugin, type PluginListenerHandle } from "@capacitor/core";
import { isNative } from "./platform";

// Bridge to the native Liquid Glass tab bar (ios/App/App/NativeTabBarPlugin.swift).
// On iOS 26 the system draws the real bar over the web view; the web app only
// tells it which tab is current and when to hide, and listens for taps.
interface NativeTabBarPlugin {
  isAvailable(): Promise<{ available: boolean }>;
  setSelected(options: { index: number }): Promise<void>;
  setHidden(options: { hidden: boolean }): Promise<void>;
  setAppearance(options: { style: "system" | "light" | "dark" }): Promise<void>;
  addListener(
    event: "tabSelected",
    listener: (data: { index: number }) => void,
  ): Promise<PluginListenerHandle>;
}

export const NativeTabBar = registerPlugin<NativeTabBarPlugin>("NativeTabBar");

/** Resolves to true only inside the iOS app on iOS 26 or later. */
export async function nativeTabBarAvailable(): Promise<boolean> {
  if (!isNative) return false;
  try {
    return (await NativeTabBar.isAvailable()).available;
  } catch {
    // An older app build without the plugin: keep the web bar.
    return false;
  }
}
