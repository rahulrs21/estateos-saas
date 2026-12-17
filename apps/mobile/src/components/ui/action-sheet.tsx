import { useCallback, useState, type ReactNode } from "react";
import { ActionSheetIOS, Modal, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useColors } from "@/theme";
import { hairline, radius, size } from "@/theme/tokens";

import { Text } from "./text";

export interface SheetAction {
  label: string;
  onPress: () => void;
  destructive?: boolean;
}

interface Request {
  title?: string;
  actions: SheetAction[];
}

/**
 * An action sheet: UIActionSheet on iPhone; the same choices in a grouped panel from the bottom on
 * Android. Render `sheet` once in the screen and call `show` with the choices; Cancel is added.
 */
export function useActionSheet(): { show: (request: Request) => void; sheet: ReactNode } {
  const { height } = useWindowDimensions();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const [request, setRequest] = useState<Request | null>(null);

  const show = useCallback((next: Request) => {
    if (Platform.OS === "ios") {
      const labels = [...next.actions.map(action => action.label), "Cancel"];
      const destructive = next.actions.map((action, index) => (action.destructive ? index : -1)).filter(index => index >= 0);
      ActionSheetIOS.showActionSheetWithOptions(
        { title: next.title, options: labels, cancelButtonIndex: labels.length - 1, destructiveButtonIndex: destructive },
        index => next.actions[index]?.onPress(),
      );
      return;
    }
    setRequest(next);
  }, []);

  const choose = (action: SheetAction | null) => {
    setRequest(null);
    action?.onPress();
  };

  const sheet = Platform.OS === "ios" ? null : (
    <Modal visible={request !== null} transparent animationType="slide" onRequestClose={() => choose(null)} statusBarTranslucent>
      <Pressable style={styles.backdrop} accessibilityLabel="Close" onPress={() => choose(null)} />
      <View style={[styles.panel, { paddingBottom: insets.bottom + 8 }]}>
        <View style={[styles.group, { backgroundColor: colors.surface }]}>
          {request?.title ? <Text variant="footnote" color="secondaryLabel" style={styles.title}>{request.title}</Text> : null}
          {/* A long list (a company's agents or lead sources) scrolls instead of running off the screen. */}
          <ScrollView style={{ maxHeight: height * 0.6 }} bounces={false}>
          {request?.actions.map((action, index) => (
            <Pressable
              key={action.label}
              accessibilityRole="button"
              onPress={() => choose(action)}
              style={({ pressed }) => [styles.option, { borderTopColor: colors.separator, borderTopWidth: index > 0 || request.title ? hairline : 0 }, pressed ? { backgroundColor: colors.rowPressed } : null]}
            >
              <Text variant="body" color={action.destructive ? "destructive" : "tint"}>{action.label}</Text>
            </Pressable>
          ))}
          </ScrollView>
        </View>
        <Pressable accessibilityRole="button" onPress={() => choose(null)} style={({ pressed }) => [styles.group, styles.option, { backgroundColor: pressed ? colors.rowPressed : colors.surface }]}>
          <Text variant="headline" color="tint">Cancel</Text>
        </Pressable>
      </View>
    </Modal>
  );

  return { show, sheet };
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.3)" },
  panel: { position: "absolute", left: 8, right: 8, bottom: 0, gap: 8 },
  group: { borderRadius: radius.button + 2, overflow: "hidden" },
  title: { textAlign: "center", paddingVertical: 12, paddingHorizontal: 16 },
  option: { minHeight: size.touch + 12, alignItems: "center", justifyContent: "center", paddingHorizontal: 16 },
});
