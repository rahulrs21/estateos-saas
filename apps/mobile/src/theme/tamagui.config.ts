import { defaultConfig } from "@tamagui/config/v6";
import { createTamagui } from "tamagui";

import { colors, type Colors } from "./tokens";

/*
 * Tamagui (2026-12-16, the owner's choice alongside gluestack-ui): its standard v6 config, with the
 * light and dark themes' main colours taken from src/theme/tokens.ts, so Tamagui components wear the
 * website's greens and the app's surfaces. The palette behind the tokens is in
 * theme-builder/estateos-theme.json (the tamagui-theme-generator skill), with a preview link beside it.
 */

type ThemeValues = (typeof defaultConfig.themes)["light"];

function estateOS(base: ThemeValues, palette: Colors): ThemeValues {
  return {
    ...base,
    background: palette.groupedBackground,
    "background-hover": palette.surface,
    "background-press": palette.rowPressed,
    "background-focus": palette.surface,
    color: palette.label,
    "color-hover": palette.label,
    "color-press": palette.secondaryLabel,
    "color-focus": palette.label,
    "border-color": palette.separator,
    "placeholder-color": palette.placeholder,
    "outline-color": palette.tint,
    "accent-background": palette.tint,
    "accent-color": palette.onTint,
  };
}

// Built outside the createTamagui call and given the default themes' own type, so TypeScript reuses
// that type instead of re-inferring hundreds of theme variants (which made type checks take ~50 min).
const themes: typeof defaultConfig.themes = Object.assign({}, defaultConfig.themes, {
  light: estateOS(defaultConfig.themes.light, colors.light),
  dark: estateOS(defaultConfig.themes.dark, colors.dark),
});

export const tamaguiConfig = createTamagui({ ...defaultConfig, themes });

export default tamaguiConfig;

export type Conf = typeof tamaguiConfig;

declare module "tamagui" {
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type
  interface TamaguiCustomConfig extends Conf {}
}
