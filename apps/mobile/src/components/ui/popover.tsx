import { useCallback, useState, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";

import { currentOpener, whereIs, type Rect } from "@/lib/opener";
import { useColors } from "@/theme";

import { GlassPopup } from "./glass-popup";
import { PressScale } from "./press-scale";
import { Text } from "./text";

/**
 * Liquid Glass's Popover: a little more about one control, unfolding from the control itself.
 * Render `popover` once and call `open` from a PressScale's onPress. A tap outside, Back or one of
 * its buttons closes it.
 */
export function usePopover({ title, description, action }: {
  title: string;
  description: string;
  action?: { label: string; onPress: () => void } | null;
}): { open: () => void; popover: ReactNode } {
  const colors = useColors();
  const [state, setState] = useState<{ from: Rect; closing: boolean } | null>(null);
  const open = useCallback(() => {
    const button = currentOpener();
    if (button) whereIs(button, from => { if (from) setState({ from, closing: false }); });
  }, []);
  const close = useCallback(() => setState(current => (current ? { ...current, closing: true } : null)), []);
  const gone = useCallback(() => setState(null), []);
  const popover = state ? (
    <GlassPopup from={state.from} side="over" width={288} label={title} closing={state.closing} onClose={close} onGone={gone}>
      <View style={styles.pane}>
        <View style={styles.words}>
          <Text variant="headline" accessibilityRole="header">{title}</Text>
          <Text variant="subhead" color="secondaryLabel">{description}</Text>
        </View>
        {action ? (
          <PressScale accessibilityRole="button" hitSlop={0} swellTo={1.03} onPress={() => { close(); action.onPress(); }} style={[styles.button, { backgroundColor: colors.tint }]}>
            <Text variant="subhead" weight="600" style={{ color: colors.onTint }}>{action.label}</Text>
          </PressScale>
        ) : null}
        <PressScale accessibilityRole="button" hitSlop={0} swellTo={1.03} onPress={close} style={[styles.button, { backgroundColor: colors.fill }]}>
          <Text variant="subhead" weight="600">Done</Text>
        </PressScale>
      </View>
    </GlassPopup>
  ) : null;
  return { open, popover };
}

const styles = StyleSheet.create({
  pane: { padding: 14, gap: 8 },
  words: { gap: 6, paddingHorizontal: 6, paddingTop: 6, paddingBottom: 8 },
  button: { minHeight: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
});
