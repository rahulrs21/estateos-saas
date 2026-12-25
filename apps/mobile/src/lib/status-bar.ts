import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useSyncExternalStore } from "react";

/**
 * Whether a screen in front has a dark or green top that needs light status bar text. Screens are
 * counted, not switched on and off: when moving between two of them, the old one may leave after
 * the new one arrived, and its "back to normal" would turn the new screen's clock dark on green.
 */
let screens = 0;
const listeners = new Set<() => void>();

function add(change: 1 | -1) {
  screens += change;
  for (const listener of listeners) listener();
}

/** Light status bar text while this screen is in front. */
export function useLightStatusBar() {
  useFocusEffect(useCallback(() => {
    add(1);
    return () => add(-1);
  }, []));
}

/** The same for something that covers the app without being a screen (App Lock, Copilot Voice). */
export function useLightStatusBarWhileShown() {
  useEffect(() => {
    add(1);
    return () => add(-1);
  }, []);
}

/** For the root layout, which owns the status bar. */
export function useLightTop(): boolean {
  return useSyncExternalStore(listener => {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  }, () => screens > 0);
}
