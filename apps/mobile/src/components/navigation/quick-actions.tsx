import * as Haptics from "expo-haptics";
import { router, type Href } from "expo-router";
import { useEffect, useState } from "react";
import { Modal, Pressable, StyleSheet, View } from "react-native";
import Animated, { FadeIn, FadeInDown, FadeOut, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from "react-native-reanimated";

import "@/lib/nativewind-interop";
import { PressableScale } from "@/components/motion";
import { Text } from "@/components/ui/text";
import { Gradient } from "@/design/gradient";
import { Icon, type IconName } from "@/design/icon";
import { useTheme } from "@/design/theme";
import { SPRING, staggerDelay } from "@/lib/motion";

/** What the + offers: only actions the app can really do on the phone. */
const ACTIONS: { icon: IconName; label: string; hint: string; colors: readonly [string, string]; href: Href }[] = [
  { icon: "plus", label: "New lead", hint: "Add a lead", colors: ["#2dd4bf", "#0d9488"], href: "/lead-form" },
  { icon: "mic", label: "Talk to your CRM", hint: "Copilot voice mode", colors: ["#38bdf8", "#0369a1"], href: { pathname: "/copilot", params: { voice: "1" } } },
  { icon: "sparkles", label: "Ask AI", hint: "Ask the Copilot", colors: ["#a78bfa", "#6d28d9"], href: "/copilot" },
];

/**
 * The floating + (docs/mobile/DESIGN_GUIDE.md, "App-wide"): it turns into a ×, the screen dims, and
 * the quick actions fan out above it one after another.
 */
export function QuickActions({ bottomOffset }: { bottomOffset: number }) {
  const { materials } = useTheme();
  const reduceMotion = useReducedMotion();
  const [open, setOpen] = useState(false);
  const turn = useSharedValue(0);
  useEffect(() => { turn.set(withSpring(open ? 1 : 0, SPRING)); }, [open, turn]);
  const plus = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.get() * 45}deg` }] }));

  function toggle(next: boolean) {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
    setOpen(next);
  }

  const button = (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={open ? "Close quick actions" : "Quick actions"}
      accessibilityState={{ expanded: open }}
      haptic={false}
      scaleTo={0.9}
      onPress={() => toggle(!open)}
      style={styles.fab}
    >
      <Gradient colors={materials.brand} style={styles.fabFill}>
        <Animated.View style={plus}><Icon name="plus" size={26} color={materials.brandText} /></Animated.View>
      </Gradient>
    </PressableScale>
  );

  return (
    <>
      <View pointerEvents="box-none" style={[styles.anchor, { bottom: bottomOffset }]}>{open ? null : button}</View>
      <Modal visible={open} transparent animationType="none" statusBarTranslucent onRequestClose={() => setOpen(false)}>
        <Animated.View entering={reduceMotion ? undefined : FadeIn.duration(180)} exiting={reduceMotion ? undefined : FadeOut.duration(150)} style={StyleSheet.absoluteFill}>
          <Pressable accessibilityRole="button" accessibilityLabel="Close quick actions" onPress={() => setOpen(false)} className="flex-1 bg-black/45" />
        </Animated.View>
        <View pointerEvents="box-none" style={[styles.anchor, { bottom: bottomOffset }]}>
          <View className="mb-4 items-end gap-3">
            {ACTIONS.map((action, index) => (
              <Animated.View key={action.label} entering={reduceMotion ? undefined : FadeInDown.delay(staggerDelay(ACTIONS.length - 1 - index) + 40).springify().damping(SPRING.damping).stiffness(SPRING.stiffness)}>
                <PressableScale
                  accessibilityRole="button"
                  accessibilityLabel={action.label}
                  accessibilityHint={action.hint}
                  onPress={() => { setOpen(false); router.push(action.href); }}
                  className="flex-row items-center gap-3"
                >
                  <View className="rounded-full bg-card px-3 py-2 shadow-sm shadow-black/20">
                    <Text className="text-sm font-bold">{action.label}</Text>
                  </View>
                  <Gradient colors={action.colors} style={styles.action}><Icon name={action.icon} size={22} color="#ffffff" /></Gradient>
                </PressableScale>
              </Animated.View>
            ))}
          </View>
          {button}
        </View>
      </Modal>
    </>
  );
}

const SIZE = 58;
const styles = StyleSheet.create({
  anchor: { position: "absolute", right: 18, alignItems: "flex-end" },
  fab: { width: SIZE, height: SIZE, borderRadius: SIZE / 2, shadowColor: "#000000", shadowOpacity: 0.25, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 8 },
  fabFill: { flex: 1, borderRadius: SIZE / 2, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  action: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", overflow: "hidden" },
});
