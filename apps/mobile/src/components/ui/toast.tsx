import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AccessibilityInfo, Pressable, StyleSheet, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { FadeInUp, FadeOutUp, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import { DURATION, EASE_OUT, SNAP_BACK } from "@/lib/motion";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Glyph } from "./glyph";
import { Text } from "./text";
import { useGlassPane, useScheme, useSolidColors } from "@/theme";

export type ToastTone = "success" | "error";

interface ToastMessage {
  id: number;
  message: string;
  tone: ToastTone;
}

type ShowToast = (message: string, tone?: ToastTone) => void;

const ToastContext = createContext<ShowToast | null>(null);

/** How long a toast stays; long enough to read a short sentence twice. */
export const TOAST_DURATION_MS = 3000;

/**
 * Short confirmations ("Moved to Qualified") at the top of the screen. One at a time: a new
 * toast replaces the current one. Screen readers hear it, and a tap dismisses it. Silent: the
 * vibration belongs to the save itself (lib/haptics).
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const next = useRef(0);

  const show = useCallback<ShowToast>((message, tone = "success") => {
    next.current += 1;
    setToast({ id: next.current, message, tone });
    AccessibilityInfo.announceForAccessibility(message);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(current => (current?.id === toast.id ? null : current)), TOAST_DURATION_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  const value = useMemo(() => show, [show]);
  return (
    <ToastContext.Provider value={value}>
      {children}
      {toast ? <ToastView key={toast.id} toast={toast} onDismiss={() => setToast(null)} /> : null}
    </ToastContext.Provider>
  );
}

/** Built once: a message comes down from the top (250 ms ease-out) and leaves the way it came, faster. */
const TOAST_ENTER = FadeInUp.duration(DURATION.enter).easing(EASE_OUT);
const TOAST_EXIT = FadeOutUp.duration(DURATION.exit).easing(EASE_OUT);

/**
 * A message at the top. Swipe it up or sideways to dismiss (a flick is enough: velocity or
 * distance); let go short of that and it springs back with the finger's speed. Tap dismisses too.
 */
function ToastView({ toast, onDismiss }: { toast: ToastMessage; onDismiss: () => void }) {
  const colors = useSolidColors();
  const dark = useScheme() === "dark";
  const pane = useGlassPane();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const tint = toast.tone === "success" ? colors.tint : colors.destructive;
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const swipe = useMemo(() => Gesture.Pan()
    .onUpdate(event => {
      x.set(event.translationX);
      y.set(Math.min(0, event.translationY));
    })
    .onEnd(event => {
      const away = event.translationY < -24 || Math.abs(event.translationX) > 90 || event.velocityY < -500 || Math.abs(event.velocityX) > 500;
      if (away) {
        if (Math.abs(event.translationX) > Math.abs(event.translationY)) x.set(withTiming(Math.sign(event.translationX) * 500, { duration: DURATION.exit, easing: EASE_OUT }));
        else y.set(withTiming(-200, { duration: DURATION.exit, easing: EASE_OUT }));
        scheduleOnRN(onDismiss);
      } else {
        x.set(withSpring(0, { ...SNAP_BACK, velocity: event.velocityX }));
        y.set(withSpring(0, { ...SNAP_BACK, velocity: event.velocityY }));
      }
    }), [x, y, onDismiss]);
  const dragged = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }, { translateY: y.get() }], opacity: 1 - Math.min(0.6, Math.abs(x.get()) / 400) }));
  return (
    <Animated.View
      entering={reduceMotion ? FadeInUp.duration(DURATION.enter).withInitialValues({ transform: [{ translateY: 0 }] }) : TOAST_ENTER}
      exiting={TOAST_EXIT}
      pointerEvents="box-none"
      style={[styles.host, { top: insets.top + 8 }]}
    >
      <GestureDetector gesture={swipe}>
      <Animated.View style={[styles.fit, dragged]}>
      <Pressable
        accessibilityRole="alert"
        accessibilityLabel={toast.message}
        accessibilityHint="Dismisses this message"
        onPress={onDismiss}
        style={[styles.toast, pane
          // No elevation on glass: Android would draw the shadow through it.
          ? { backgroundColor: pane.face, borderColor: pane.edge, elevation: 0, borderWidth: 1 }
          : { backgroundColor: colors.surface, borderColor: dark ? "rgba(255,255,255,0.12)" : "transparent" }]}
      >
        <View style={[styles.icon, { backgroundColor: toast.tone === "success" ? colors.circleFill : "rgba(255,59,48,0.14)" }]}>
          <Glyph name={toast.tone === "success" ? "checkCircle" : "warning"} size={16} color={tint} />
        </View>
        <View style={styles.text}>
          <Text variant="subhead" weight="600" numberOfLines={3}>{toast.message}</Text>
        </View>
      </Pressable>
      </Animated.View>
      </GestureDetector>
    </Animated.View>
  );
}

export function useToast(): ShowToast {
  const show = useContext(ToastContext);
  if (!show) throw new Error("useToast must be used inside ToastProvider.");
  return show;
}

const styles = StyleSheet.create({
  host: { position: "absolute", left: 16, right: 16, alignItems: "center", zIndex: 1000, elevation: 1000 },
  // Without it a long message is measured at its own maximum and runs off a phone's screen.
  fit: { maxWidth: "100%" },
  toast: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    maxWidth: 520,
    minHeight: 48,
    paddingStart: 8,
    paddingEnd: 18,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: "#0A2C25",
    shadowOpacity: 0.16,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  icon: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  text: { flexShrink: 1 },
});
