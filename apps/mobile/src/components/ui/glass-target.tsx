import { requireOptionalNativeModule } from "expo";
import type * as ExpoBlur from "expo-blur";
import { createRef, type ComponentRef, type ReactNode, type RefObject } from "react";
import { Platform, View, type StyleProp, type ViewStyle } from "react-native";

/*
 * Real blur behind the floating glass tab bar on Android. expo-blur's native Android blur draws the
 * content of a BlurTargetView. Wrapping the whole native tab container gave only a flat tint (the
 * tab screens were not drawn into it), so each tab screen wraps its own content in a GlassTarget
 * instead, and the bar blurs the active screen's target. Where the installed build has no native
 * blur (and on iPhone, which keeps Apple's own bar) a GlassTarget is a plain view.
 */

export const androidBlur: typeof ExpoBlur | null = (() => {
  if (Platform.OS !== "android") return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- only when the native module exists
    return requireOptionalNativeModule("ExpoBlur") ? (require("expo-blur") as typeof ExpoBlur) : null;
  } catch {
    return null;
  }
})();

export type GlassTargetRef = RefObject<ComponentRef<typeof View> | null>;

const targets = new Map<string, GlassTargetRef>();

/** The blur target of one tab screen, the same object on every call. */
export function glassTargetRef(key: string): GlassTargetRef {
  let ref = targets.get(key);
  if (!ref) {
    ref = createRef<ComponentRef<typeof View>>();
    targets.set(key, ref);
  }
  return ref;
}

/** Wraps a tab screen's content so the glass bar can blur it. */
export function GlassTarget({ tab, style, children }: { tab: string; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  if (!androidBlur) return <View style={style}>{children}</View>;
  return <androidBlur.BlurTargetView ref={glassTargetRef(tab)} style={style}>{children}</androidBlur.BlurTargetView>;
}
