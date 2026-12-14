import { File, Paths } from "expo-file-system";
import { Appearance } from "react-native";

/*
 * Light or dark mode (docs/mobile/DESIGN_GUIDE.md, "App-wide"): the phone's setting by default, or
 * always light or always dark. The choice is stored on this phone and applied through React
 * Native's own override, so every screen (and NativeWind's dark: classes) follows it.
 */

export type AppearanceMode = "system" | "light" | "dark";
export const APPEARANCE_MODES: AppearanceMode[] = ["system", "light", "dark"];

const file = () => new File(Paths.document, "appearance.json");

export function parseAppearance(text: string | null): AppearanceMode {
  try {
    const value: unknown = text ? JSON.parse(text) : null;
    if (typeof value === "object" && value !== null && "mode" in value && APPEARANCE_MODES.includes(value.mode as AppearanceMode)) return value.mode as AppearanceMode;
  } catch {
    // unreadable: the phone's setting
  }
  return "system";
}

export function readAppearance(): AppearanceMode {
  try {
    const stored = file();
    return parseAppearance(stored.exists ? stored.textSync() : null);
  } catch {
    return "system";
  }
}

export function applyAppearance(mode: AppearanceMode) {
  Appearance.setColorScheme(mode === "system" ? "unspecified" : mode);
}

/** Applies and stores the choice; a failed save still applies it for this session. */
export async function saveAppearance(mode: AppearanceMode) {
  applyAppearance(mode);
  try {
    await file().write(JSON.stringify({ mode }));
  } catch {
    // ignore: applied for now
  }
}
