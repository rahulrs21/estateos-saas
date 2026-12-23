import { File, Paths } from "expo-file-system";

import { setScheme } from "@/theme";
import { setGlass } from "@/theme/glass";

/*
 * Light or dark mode (the phone's setting by default, or always light or always dark) and the
 * Liquid Glass look, off by default. The choices are stored on this phone. The mode is applied
 * through React Native's own override and the look through the theme, so every screen follows them.
 */

export type AppearanceMode = "system" | "light" | "dark";
export const APPEARANCE_MODES: AppearanceMode[] = ["system", "light", "dark"];
export interface AppearanceChoice { mode: AppearanceMode; glass: boolean }

const file = () => new File(Paths.document, "appearance.json");

export function parseAppearance(text: string | null): AppearanceChoice {
  try {
    const value: unknown = text ? JSON.parse(text) : null;
    if (typeof value === "object" && value !== null) {
      const { mode, glass } = value as { mode?: unknown; glass?: unknown };
      return { mode: APPEARANCE_MODES.find(known => known === mode) ?? "system", glass: glass === true };
    }
  } catch {
    // unreadable: the defaults
  }
  return { mode: "system", glass: false };
}

export function readAppearance(): AppearanceChoice {
  try {
    const stored = file();
    return parseAppearance(stored.exists ? stored.textSync() : null);
  } catch {
    return parseAppearance(null);
  }
}

export function applyAppearance({ mode, glass }: AppearanceChoice) {
  setScheme(mode === "system" ? "unspecified" : mode);
  setGlass(glass);
}

/** Applies and stores the choice; a failed save still applies it for this session. */
export async function saveAppearance(choice: AppearanceChoice) {
  applyAppearance(choice);
  try {
    await file().write(JSON.stringify(choice));
  } catch {
    // ignore: applied for now
  }
}
