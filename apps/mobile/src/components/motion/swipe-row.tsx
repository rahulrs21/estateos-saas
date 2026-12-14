import * as Haptics from "expo-haptics";
import type { ReactNode } from "react";
import { Pressable, View } from "react-native";
import Swipeable from "react-native-gesture-handler/ReanimatedSwipeable";
import Animated, { Extrapolation, interpolate, useAnimatedReaction, useAnimatedStyle, type SharedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import "@/lib/nativewind-interop";
import { Text } from "@/components/ui/text";
import { Icon, type IconName } from "@/design/icon";
import { cn } from "@/lib/utils";

export interface SwipeAction {
  key: string;
  label: string;
  icon: IconName;
  /** Token classes for the button: its background and the matching text colour. */
  className: string;
  textClassName: string;
  iconColor: string;
  onPress: () => void;
}

/**
 * A row with actions behind it (docs/mobile/DESIGN_GUIDE.md): swipe right for `left` actions, left
 * for `right` ones. The buttons scale in as the row slides, with a light tick when they are fully
 * open. Screen readers get the same actions from the row itself (see `swipeAccessibility`).
 */
export function SwipeRow({ left, right, children }: { left?: SwipeAction[]; right?: SwipeAction[]; children: ReactNode }) {
  if (!left?.length && !right?.length) return <>{children}</>;
  return (
    <Swipeable
      friction={1.6}
      leftThreshold={56}
      rightThreshold={56}
      overshootLeft={false}
      overshootRight={false}
      renderLeftActions={left?.length ? (progress, _translation, methods) => <Actions actions={left} progress={progress} close={methods.close} /> : undefined}
      renderRightActions={right?.length ? (progress, _translation, methods) => <Actions actions={right} progress={progress} close={methods.close} /> : undefined}
    >
      {children}
    </Swipeable>
  );
}

function Actions({ actions, progress, close }: { actions: SwipeAction[]; progress: SharedValue<number>; close: () => void }) {
  // A light tick as the actions open fully.
  useAnimatedReaction(() => progress.get() >= 1, (open, before) => { if (open && before === false) scheduleOnRN(tick); });
  return (
    <View className="flex-row gap-2 px-2">
      {actions.map((action, index) => <ActionButton key={action.key} action={action} index={index} progress={progress} close={close} />)}
    </View>
  );
}

function ActionButton({ action, index, progress, close }: { action: SwipeAction; index: number; progress: SharedValue<number>; close: () => void }) {
  const style = useAnimatedStyle(() => {
    const shown = interpolate(progress.get(), [0.15 + index * 0.15, 0.85 + index * 0.1], [0, 1], Extrapolation.CLAMP);
    return { opacity: shown, transform: [{ scale: 0.5 + shown * 0.5 }] };
  });
  return (
    <Animated.View style={style}>
      <Pressable
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        onPress={() => { close(); action.onPress(); }}
        className={cn("h-full w-[74px] items-center justify-center gap-1 rounded-2xl", action.className)}
      >
        <Icon name={action.icon} size={20} color={action.iconColor} />
        <Text className={cn("text-[11px] font-bold", action.textClassName)} numberOfLines={1}>{action.label}</Text>
      </Pressable>
    </Animated.View>
  );
}

function tick() {
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
}

/** The same actions for screen readers, on the row's own element (swiping is not available to them). */
export function swipeAccessibility(actions: SwipeAction[]) {
  return {
    accessibilityActions: actions.map(action => ({ name: action.key, label: action.label })),
    onAccessibilityAction: (event: { nativeEvent: { actionName: string } }) => actions.find(action => action.key === event.nativeEvent.actionName)?.onPress(),
  };
}
