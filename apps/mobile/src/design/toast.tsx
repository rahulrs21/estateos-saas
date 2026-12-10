import { radius, spacing } from "@estateos/shared/tokens";
import * as Haptics from "expo-haptics";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AccessibilityInfo, Pressable, StyleSheet, View } from "react-native";
import Animated, { FadeInUp, FadeOutUp } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Icon } from "./icon";
import { Text } from "./text";
import { useTheme } from "./theme";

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
 * toast replaces the current one. Screen readers hear it, and a tap dismisses it.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const next = useRef(0);

  const show = useCallback<ShowToast>((message, tone = "success") => {
    next.current += 1;
    setToast({ id: next.current, message, tone });
    AccessibilityInfo.announceForAccessibility(message);
    Haptics.notificationAsync(tone === "success" ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Error).catch(() => undefined);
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

function ToastView({ toast, onDismiss }: { toast: ToastMessage; onDismiss: () => void }) {
  const { colors, tiles } = useTheme();
  const insets = useSafeAreaInsets();
  const tint = toast.tone === "success" ? tiles.teal.fg : colors.destructive;
  return (
    <Animated.View
      entering={FadeInUp.duration(180)}
      exiting={FadeOutUp.duration(160)}
      pointerEvents="box-none"
      style={[styles.host, { top: insets.top + spacing[2] }]}
    >
      <Pressable
        accessibilityRole="alert"
        accessibilityLabel={toast.message}
        accessibilityHint="Dismisses this message"
        onPress={onDismiss}
        style={[styles.toast, { backgroundColor: colors.popover, borderColor: colors.border }]}
      >
        <Icon name={toast.tone === "success" ? "checkCircle" : "warning"} size={18} color={tint} />
        <View style={styles.text}>
          <Text variant="footnote" weight="600" numberOfLines={3}>{toast.message}</Text>
        </View>
      </Pressable>
    </Animated.View>
  );
}

export function useToast(): ShowToast {
  const show = useContext(ToastContext);
  if (!show) throw new Error("useToast must be used inside ToastProvider.");
  return show;
}

const styles = StyleSheet.create({
  host: { position: "absolute", left: spacing[4], right: spacing[4], alignItems: "center", zIndex: 1000, elevation: 1000 },
  toast: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing[2],
    maxWidth: 520,
    minHeight: 44,
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[3],
    borderRadius: radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: "#000",
    shadowOpacity: 0.12,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  text: { flexShrink: 1 },
});
