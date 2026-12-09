import { colors, tiles, type ColorScheme } from "@estateos/shared/tokens";
import { DarkTheme, DefaultTheme, type Theme as NavigationTheme } from "expo-router";
import { useColorScheme } from "react-native";

export interface Theme {
  scheme: ColorScheme;
  colors: (typeof colors)[ColorScheme];
  tiles: (typeof tiles)[ColorScheme];
}

export function themeFor(scheme: ColorScheme): Theme {
  return { scheme, colors: colors[scheme], tiles: tiles[scheme] };
}

/** The EstateOS palette for the phone's current light or dark setting. */
export function useTheme(): Theme {
  return themeFor(useColorScheme() === "dark" ? "dark" : "light");
}

/** Colours for navigation chrome (headers, tab bars, screen backgrounds). */
export function navigationTheme({ scheme, colors: palette }: Theme): NavigationTheme {
  const base = scheme === "dark" ? DarkTheme : DefaultTheme;
  return {
    ...base,
    colors: {
      ...base.colors,
      primary: palette.primary,
      background: palette.background,
      card: palette.card,
      text: palette.foreground,
      border: palette.border,
      notification: palette.destructive,
    },
  };
}
