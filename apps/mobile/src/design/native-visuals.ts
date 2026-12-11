import { requireOptionalNativeModule } from "expo";
import type { BlurView as BlurViewType } from "expo-blur";
import type { GlassView as GlassViewType } from "expo-glass-effect";
import type { LinearGradient as LinearGradientType } from "expo-linear-gradient";
import { Platform } from "react-native";

/*
 * Native visual effects (gradients, blur, Liquid Glass) load only when the installed build has
 * them, so an older development build keeps working with plain fills instead of crashing. A new
 * build (EAS) brings the full effect. Under Jest none are present and plain fills are used.
 */

const has = (name: string) => {
  try {
    return Boolean(requireOptionalNativeModule(name));
  } catch {
    return false;
  }
};

/* eslint-disable @typescript-eslint/no-require-imports -- loaded only when the native module exists */
export const LinearGradient: typeof LinearGradientType | null = has("ExpoLinearGradient") ? require("expo-linear-gradient").LinearGradient : null;
export const BlurView: typeof BlurViewType | null = Platform.OS === "ios" && has("ExpoBlur") ? require("expo-blur").BlurView : null;
const glassModule = Platform.OS === "ios" && has("ExpoGlassEffect") ? require("expo-glass-effect") : null;
/* eslint-enable @typescript-eslint/no-require-imports */

/** Apple's Liquid Glass (iOS 26 and later). */
export const GlassView: typeof GlassViewType | null = glassModule?.isLiquidGlassAvailable() ? glassModule.GlassView : null;
