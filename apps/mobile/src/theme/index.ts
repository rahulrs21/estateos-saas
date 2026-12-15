import { useColorScheme } from "react-native";

import { colors, type ColorScheme, type Colors } from "./tokens";

export * from "./tokens";

/** Light or dark, following the phone (or the Account appearance choice, applied through React Native). */
export function useScheme(): ColorScheme {
  return useColorScheme() === "dark" ? "dark" : "light";
}

/** The colour tokens for the current light or dark appearance. */
export function useColors(): Colors {
  return colors[useScheme()];
}
