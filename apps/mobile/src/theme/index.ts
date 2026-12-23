import { useSyncExternalStore } from "react";
import { Appearance, type ColorSchemeName, type ViewStyle } from "react-native";

import { useGlass } from "./glass";
import { colors, glassColors, glassPane, type ColorScheme, type Palette } from "./tokens";

export * from "./tokens";
export { useGlass } from "./glass";

const schemeListeners = new Set<() => void>();
const subscribeScheme = (listener: () => void) => {
  schemeListeners.add(listener);
  const phone = Appearance.addChangeListener(listener);
  return () => { schemeListeners.delete(listener); phone.remove(); };
};
const readScheme = (): ColorScheme => (Appearance.getColorScheme() === "dark" ? "dark" : "light");

/**
 * Applies light, dark or the phone's setting, and tells every screen in the same step. React Native
 * on its own tells them only when the phone answers, and until then half a page showed the new mode.
 */
export function setScheme(scheme: ColorSchemeName | "unspecified") {
  Appearance.setColorScheme(scheme as ColorSchemeName);
  for (const listener of schemeListeners) listener();
}

/** Light or dark, following the phone (or the Account appearance choice). */
export function useScheme(): ColorScheme {
  return useSyncExternalStore(subscribeScheme, readScheme);
}

/** The colour tokens for the current appearance: light or dark, solid or Liquid Glass. */
export function useColors(): Palette {
  const palettes = useGlass() ? glassColors : colors;
  return palettes[useScheme()];
}

/** The solid tokens whatever the look, for what floats over other content: menus, toasts, pinned bars. */
export function useSolidColors(): Palette {
  return colors[useScheme()];
}

/** The face and rim of something that floats, in Liquid Glass; null in the solid look. */
export function useGlassPane(): (typeof glassPane)["light"] | null {
  const scheme = useScheme();
  return useGlass() ? glassPane[scheme] : null;
}

/** What cards lie on: the plain grey, or in Liquid Glass soft light for them to show. */
export function groundStyle(palette: Palette): ViewStyle {
  return palette.ground
    ? { backgroundColor: palette.groupedBackground, experimental_backgroundImage: palette.ground }
    : { backgroundColor: palette.groupedBackground };
}

/** A card's edge: its usual shadow, or the lit rim of glass (never a shadow or elevation: see rim in tokens.ts). */
export function cardEdge(palette: Palette, shadow: ViewStyle | null): ViewStyle | null {
  return palette.glassEdge ?? shadow;
}
