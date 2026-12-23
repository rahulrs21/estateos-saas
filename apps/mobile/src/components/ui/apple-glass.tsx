import { GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from "expo-glass-effect";
import { Platform, StyleSheet } from "react-native";

import { useGlass, useScheme } from "@/theme";

/** Apple's own Liquid Glass: iOS 26 and later. Some betas crash without the second check. Both answers are cached by Expo. */
export function appleGlassAvailable(): boolean {
  if (Platform.OS !== "ios") return false;
  try { return isLiquidGlassAvailable() && isGlassEffectAPIAvailable(); } catch { return false; }
}

/** Whether a control here is made of Apple's glass; otherwise it draws its own fill and rim. */
export function useAppleGlass(): boolean {
  return useGlass() && appleGlassAvailable();
}

/**
 * The glass behind a floating control, as its first child; nothing where Apple's glass is not drawn.
 * "clear" suits the calm green header, "regular" a photo. Never fade it or a parent with opacity:
 * iOS then skips the effect.
 */
export function AppleGlass({ radius, look = "clear", scheme }: { radius: number; look?: "clear" | "regular"; scheme?: "light" | "dark" }) {
  const shown = useAppleGlass();
  const mode = useScheme();
  return shown ? <GlassView glassEffectStyle={look} colorScheme={scheme ?? mode} pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: radius }]} /> : null;
}
