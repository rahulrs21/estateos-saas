import { colors, tiles, type ColorScheme } from "@estateos/shared/tokens";
import { DarkTheme, DefaultTheme, type Theme as NavigationTheme } from "expo-router";
import { useMemo } from "react";
import { useColorScheme } from "react-native";

/**
 * The app's own visual layer on top of the shared EstateOS tokens: glass surfaces, gradients and
 * depth. Brand colours stay the web's (packages/shared tokens); these only add materials.
 */
const materials = {
  light: {
    /** The page behind everything: a cool off-white. */
    canvas: "#f3f6f8",
    glassFill: "rgba(255,255,255,0.74)",
    glassStrong: "rgba(255,255,255,0.9)",
    /** The bright top edge of a glass surface. */
    glassRim: "rgba(255,255,255,0.95)",
    glassBorder: "rgba(16,42,52,0.08)",
    shadow: "#0d2a33",
    shadowOpacity: 0.08,
    /** Soft light behind headers: mint, then sky. */
    aurora: ["#bfeee0", "#d7e8ff", "#f3f6f8"] as const,
    /** White text sits on it (buttons, the member's chat bubbles): both ends keep 4.5:1. */
    brand: ["#0b866b", "#065f4f"] as const,
    brandText: "#ffffff",
  },
  dark: {
    canvas: "#0b151b",
    glassFill: "rgba(30,48,58,0.62)",
    glassStrong: "rgba(34,54,65,0.86)",
    glassRim: "rgba(255,255,255,0.16)",
    glassBorder: "rgba(255,255,255,0.07)",
    shadow: "#000000",
    shadowOpacity: 0.35,
    aurora: ["#0f4a43", "#13294a", "#0b151b"] as const,
    brand: ["#7be3c8", "#3fb59a"] as const,
    brandText: "#06221d",
  },
} as const;

/** Name-keyed gradients for avatars, so each person keeps one recognisable colour. */
const avatarGradients = [
  ["#34d399", "#059669"], ["#60a5fa", "#2563eb"], ["#a78bfa", "#7c3aed"], ["#f472b6", "#db2777"],
  ["#fbbf24", "#d97706"], ["#22d3ee", "#0891b2"], ["#fb923c", "#ea580c"], ["#818cf8", "#4f46e5"],
] as const;

/** Rounded shapes: iOS-style continuous corners. */
export const shape = { card: 20, control: 14, sheet: 24 } as const;

export interface Theme {
  scheme: ColorScheme;
  colors: (typeof colors)[ColorScheme];
  tiles: (typeof tiles)[ColorScheme];
  materials: (typeof materials)[ColorScheme];
  avatarGradients: typeof avatarGradients;
}

export function themeFor(scheme: ColorScheme): Theme {
  return { scheme, colors: colors[scheme], tiles: tiles[scheme], materials: materials[scheme], avatarGradients };
}

/** A soft, wide shadow for raised cards and controls. */
export function elevation({ materials: m }: Theme, level: 1 | 2 | 3 = 1) {
  return {
    shadowColor: m.shadow,
    shadowOpacity: m.shadowOpacity * level,
    shadowRadius: 8 * level + 4,
    shadowOffset: { width: 0, height: 2 * level + 2 },
    elevation: level * 2,
  };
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
export function navigationTheme(theme: Theme): NavigationTheme {
  const { scheme, colors: palette } = theme;
  const base = scheme === "dark" ? DarkTheme : DefaultTheme;
  return {
    ...base,
    colors: {
      ...base.colors,
      primary: palette.primary,
      background: theme.materials.canvas,
      card: palette.card,
      text: palette.foreground,
      border: palette.border,
      notification: palette.destructive,
    },
  };
}
