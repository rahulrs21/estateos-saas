import { createContext, useContext, useSyncExternalStore } from "react";
import { AccessibilityInfo, Platform } from "react-native";

/*
 * Liquid Glass, the look chosen in Account under Appearance: on or off, for every screen at once.
 * useColors() then returns the glass palettes (tokens.ts), so screens follow without knowing.
 * A phone set to show solid, high-contrast text wins over the choice: the glass stays off.
 */

let chosen = false;
let solidWanted = false;
const listeners = new Set<() => void>();
const changed = () => { for (const listener of listeners) listener(); };
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };

/** Turns the look on or off for this session; features/appearance stores the choice. */
export function setGlass(on: boolean) {
  if (on === chosen) return;
  chosen = on;
  changed();
}

/** Whether the look is drawn right now, for code outside a component (lib/ask). */
export const glassShown = () => chosen && !solidWanted;

/** Follows the phone's own setting: Reduce Transparency on iPhone, High contrast text on Android. */
export function watchSolidSetting(): () => void {
  const apply = (on: boolean) => {
    if (on === solidWanted) return;
    solidWanted = on;
    changed();
  };
  const ios = Platform.OS === "ios";
  const read = ios ? AccessibilityInfo.isReduceTransparencyEnabled() : AccessibilityInfo.isHighTextContrastEnabled();
  read.then(apply, () => undefined);
  const subscription = AccessibilityInfo.addEventListener(ios ? "reduceTransparencyChanged" : "highTextContrastChanged", apply);
  return () => subscription.remove();
}

const Solid = createContext(false);
/** Around content that floats over a dimmed screen (Quick Look's card): it keeps its solid colours. */
export const SolidSurfaces = Solid.Provider;

/** Whether this part of the screen is drawn as glass. */
export function useGlass(): boolean {
  const on = useSyncExternalStore(subscribe, () => chosen && !solidWanted);
  return !useContext(Solid) && on;
}

/** Whether the phone's own setting keeps the glass off, whatever is chosen. */
export function useGlassHeldOff(): boolean {
  return useSyncExternalStore(subscribe, () => solidWanted);
}
