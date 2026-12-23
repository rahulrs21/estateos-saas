import { useCallback, useState, type ReactNode } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import Animated, { FadeIn, SlideInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { EASE_OUT } from "@/lib/motion";
import { useGlassPane, useSolidColors } from "@/theme";
import { SolidSurfaces } from "@/theme/glass";
import { hairline, radius, space } from "@/theme/tokens";

import { Glyph, type SymbolName } from "./glyph";
import { Text } from "./text";

export interface QuickAction {
  label: string;
  symbol: SymbolName;
  onPress: () => void;
  destructive?: boolean;
}

interface Request {
  /** The item itself, shown above the actions (its card, not pressable here). */
  preview: ReactNode;
  actions: QuickAction[];
}

/**
 * Quick Look: long-press a card for a preview of the item and what can be done with it, as in
 * the phone's own apps. The sheet slides up over a dimmed
 * screen and closes on a tap outside, Cancel or an action. Render `sheet` once in the screen.
 */
export function useQuickLook(): { open: (request: Request) => void; sheet: ReactNode } {
  const colors = useSolidColors();
  const pane = useGlassPane();
  const face = pane?.face ?? colors.surface;
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [request, setRequest] = useState<Request | null>(null);

  const open = useCallback((next: Request) => {
    setRequest(next);
  }, []);
  const choose = (action: QuickAction | null) => {
    setRequest(null);
    action?.onPress();
  };

  const sheet = (
    <Modal visible={request !== null} transparent animationType="none" onRequestClose={() => choose(null)} statusBarTranslucent>
      {request ? (
        <View style={styles.fill}>
          <Animated.View entering={FadeIn.duration(180)} style={[StyleSheet.absoluteFill, styles.backdrop]}>
            <Pressable style={styles.fill} accessibilityRole="button" accessibilityLabel="Close" onPress={() => choose(null)} />
          </Animated.View>
          <Animated.View entering={SlideInDown.duration(280).easing(EASE_OUT)} style={[styles.panel, { paddingBottom: insets.bottom + 10, maxHeight: height * 0.85 }]}>
            <View pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
              <SolidSurfaces value>{request.preview}</SolidSurfaces>
            </View>
            <View style={[styles.group, { backgroundColor: face }]}>
              <ScrollView bounces={false}>
                {request.actions.map((action, index) => (
                  <Pressable
                    key={action.label}
                    accessibilityRole="button"
                    accessibilityLabel={action.label}
                    onPress={() => choose(action)}
                    style={({ pressed }) => [styles.row, index > 0 ? { borderTopColor: colors.separator, borderTopWidth: hairline } : null, pressed ? { backgroundColor: colors.rowPressed } : null]}
                  >
                    <Text variant="body" color={action.destructive ? "destructive" : "label"} style={styles.label}>{action.label}</Text>
                    <Glyph name={action.symbol} size={18} color={action.destructive ? colors.destructive : colors.tint} />
                  </Pressable>
                ))}
              </ScrollView>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cancel"
              onPress={() => choose(null)}
              style={({ pressed }) => [styles.group, styles.cancel, { backgroundColor: pressed ? colors.rowPressed : face }]}
            >
              <Text variant="headline" color="tint">Cancel</Text>
            </Pressable>
          </Animated.View>
        </View>
      ) : null}
    </Modal>
  );

  return { open, sheet };
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  backdrop: { backgroundColor: "rgba(0,0,0,0.45)" },
  panel: { position: "absolute", left: space.screen, right: space.screen, bottom: 0, gap: 10 },
  group: { borderRadius: radius.richCard, borderCurve: "continuous", overflow: "hidden" },
  row: { minHeight: 52, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 18 },
  label: { flex: 1 },
  cancel: { minHeight: 54, alignItems: "center", justifyContent: "center" },
});
