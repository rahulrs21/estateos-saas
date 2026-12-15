import * as Haptics from "expo-haptics";
import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";

import "@/lib/nativewind-interop";
import { Text } from "@/components/ui/text";
import { DURATION, EASE_IN_OUT } from "@/lib/motion";
import { cn } from "@/lib/utils";

/** Equal segments with a pill that slides to the chosen one (250 ms ease-in-out, a transform), and a tick on the press. */
export function SegmentedControl<T extends string>({ options, value, onChange, label }: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  /** What screen readers call the group, e.g. "Appearance". */
  label: string;
}) {
  const [width, setWidth] = useState(0);
  const index = Math.max(0, options.findIndex(option => option.value === value));
  const x = useSharedValue(index);
  useEffect(() => { x.set(withTiming(index, { duration: DURATION.indicator, easing: EASE_IN_OUT })); }, [index, x]);
  const segment = width / Math.max(options.length, 1);
  const indicator = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() * segment }] }));
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} className="h-11 flex-row rounded-full bg-muted p-1" onLayout={event => setWidth(event.nativeEvent.layout.width - 8)}>
      {width ? <Animated.View className="absolute bottom-1 left-1 top-1 rounded-full bg-card shadow-sm shadow-black/10" style={[{ width: segment }, indicator]} /> : null}
      {options.map(option => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityLabel={option.label}
            accessibilityState={{ checked: selected }}
            onPress={() => {
              if (selected) return;
              void Haptics.selectionAsync().catch(() => undefined);
              onChange(option.value);
            }}
            className="flex-1 items-center justify-center"
          >
            <Text className={cn("text-sm", selected ? "font-bold text-foreground" : "font-medium text-muted-foreground")}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
