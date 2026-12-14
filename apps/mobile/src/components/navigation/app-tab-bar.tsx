import * as Haptics from "expo-haptics";
import type { BottomTabBarProps } from "expo-router/js-tabs";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withSpring, ZoomIn, ZoomOut, useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import "@/lib/nativewind-interop";
import { Text } from "@/components/ui/text";
import { Icon, type IconName } from "@/design/icon";
import { BlurView } from "@/design/native-visuals";
import { useTheme } from "@/design/theme";
import { SPRING } from "@/lib/motion";
import { cn } from "@/lib/utils";

export interface TabSpec { label: string; icon: IconName; badge?: number }

/** The bar's height above the safe area; the floating + sits this far up, plus the inset. */
export const TAB_BAR_HEIGHT = 58;

/**
 * The app's tab bar (docs/mobile/DESIGN_GUIDE.md, "App-wide"): a pill slides to the selected tab,
 * its icon grows, a light tick on each switch, and badges pop in with a spring.
 */
export function AppTabBar({ state, emitter, navigateToTab, tabs }: BottomTabBarProps & { tabs: Record<string, TabSpec> }) {
  const { scheme } = useTheme();
  const insets = useSafeAreaInsets();
  const [width, setWidth] = useState(0);
  const routes = state.routes.filter(route => tabs[route.name]);
  const focusedName = state.routes[state.index]?.name;
  const index = Math.max(0, routes.findIndex(route => route.name === focusedName));
  const segment = width / Math.max(routes.length, 1);
  const x = useSharedValue(index);
  useEffect(() => { x.set(withSpring(index, SPRING)); }, [index, x]);
  const indicator = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() * segment }] }));

  return (
    <View style={{ paddingBottom: Math.max(insets.bottom, 8) }} className="border-t border-border">
      {BlurView ? <BlurView intensity={90} tint={scheme === "dark" ? "systemChromeMaterialDark" : "systemChromeMaterialLight"} style={StyleSheet.absoluteFill} /> : null}
      <View className={cn("absolute inset-0", BlurView ? "bg-card/70" : "bg-card")} />
      <View className="flex-row px-2 pt-1.5" onLayout={event => setWidth(event.nativeEvent.layout.width - 16)} accessibilityRole="tablist">
        {width ? (
          <Animated.View className="absolute bottom-0 left-2 top-1.5 items-center justify-center" style={[{ width: segment }, indicator]}>
            <View className="h-full w-[76%] rounded-2xl bg-primary/10" />
          </Animated.View>
        ) : null}
        {routes.map(route => {
          const spec = tabs[route.name];
          if (!spec) return null;
          const focused = route.name === focusedName;
          return (
            <TabItem
              key={route.key}
              spec={spec}
              focused={focused}
              onPress={() => {
                const event = emitter.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
                if (!focused) void Haptics.selectionAsync().catch(() => undefined);
                if (!focused && !event.defaultPrevented) navigateToTab(route.key);
              }}
              onLongPress={() => emitter.emit({ type: "tabLongPress", target: route.key })}
            />
          );
        })}
      </View>
    </View>
  );
}

function TabItem({ spec, focused, onPress, onLongPress }: { spec: TabSpec; focused: boolean; onPress: () => void; onLongPress: () => void }) {
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();
  const grow = useSharedValue(focused ? 1 : 0);
  useEffect(() => { grow.set(withSpring(focused ? 1 : 0, SPRING)); }, [focused, grow]);
  const icon = useAnimatedStyle(() => ({ transform: [{ scale: 1 + grow.get() * 0.14 }, { translateY: -grow.get() * 1.5 }] }));
  const badge = spec.badge && spec.badge > 0 ? (spec.badge > 99 ? "99+" : String(spec.badge)) : null;
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityLabel={badge ? `${spec.label}, ${spec.badge}` : spec.label}
      accessibilityState={{ selected: focused }}
      onPress={onPress}
      onLongPress={onLongPress}
      className="flex-1 items-center gap-0.5 py-1.5"
    >
      <Animated.View style={icon}>
        <Icon name={spec.icon} size={23} color={focused ? colors.primary : colors.mutedForeground} />
        {badge ? (
          <Animated.View
            entering={reduceMotion ? undefined : ZoomIn.springify().damping(12)}
            exiting={reduceMotion ? undefined : ZoomOut.duration(150)}
            className="absolute -right-3 -top-1.5 h-[18px] min-w-[18px] items-center justify-center rounded-full border-2 border-card bg-destructive px-1"
          >
            <Text className="text-[10px] font-bold leading-3 text-background" maxFontSizeMultiplier={1.2}>{badge}</Text>
          </Animated.View>
        ) : null}
      </Animated.View>
      <Text className={cn("text-[11px]", focused ? "font-bold text-primary" : "font-medium text-muted-foreground")} maxFontSizeMultiplier={1.3} numberOfLines={1}>{spec.label}</Text>
    </Pressable>
  );
}
