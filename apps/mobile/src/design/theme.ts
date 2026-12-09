import { colors, tiles, type ColorScheme } from "@estateos/shared/tokens";
import { DarkTheme, DefaultTheme, type Theme as NavigationTheme } from "expo-router";
import { useMemo } from "react";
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

/** Styles built from the theme, rebuilt only when light/dark changes. */
export function useThemedStyles<T>(factory: (theme: Theme) => T): T {
  const theme = useTheme();
  // The factory is a module-level function in every caller, so the scheme is the only input.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => factory(theme), [theme.scheme]);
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
