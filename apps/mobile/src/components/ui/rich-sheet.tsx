import type { ComponentRef, ReactNode, RefObject } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ActionButton } from "./action-button";
import { Glyph } from "./glyph";
import { SheetHero } from "./rich-form";
import { Text } from "./text";
import { groundStyle, useColors } from "@/theme";
import { radius, space } from "@/theme/tokens";

/** `danger`: it ends or deletes something, so the button is red. */
export type SheetAction = { title: string; onPress: () => void; disabled?: boolean; busy?: boolean; busyLabel?: string; danger?: boolean };

/**
 * A task sheet in the rich look (Add Note, Assign, Follow-up, Edit Lead…): the green top with its
 * title and close button, a rounded sheet of cards, the server's message when it refused, and the
 * main action pinned at the bottom. When it has worked the button says so for a moment, and only
 * then does the sheet close (`useFinish`); closing it sooner does the same at once.
 *
 * `fullScreen`: the screen is presented as a modal, which on Android covers the status bar, so the
 * top makes room for it. Sheets (iPhone, and Android form sheets) start below it already.
 */
export function RichSheet({ title, subtitle, onClose, message, action, fullScreen = true, scrollRef, children }: {
  title: string;
  subtitle: string;
  onClose: () => void;
  /** Why the last save failed, in the server's words. */
  message?: string | null;
  action?: SheetAction | null;
  fullScreen?: boolean;
  /** To scroll back up to the message after a failed save. */
  scrollRef?: RefObject<ComponentRef<typeof ScrollView> | null>;
  children: ReactNode;
}) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView style={[styles.fill, { backgroundColor: colors.groupedBackground }]} behavior="padding">
      <SheetHero title={title} subtitle={subtitle} onClose={onClose} topInset={fullScreen && Platform.OS === "android" ? insets.top : 0} />
      <View style={[styles.sheet, groundStyle(colors)]}>
        <ScrollView ref={scrollRef} contentContainerStyle={[styles.content, action ? null : { paddingBottom: 24 + insets.bottom }]} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive">
          {message ? <SheetMessage text={message} /> : null}
          {children}
        </ScrollView>
        {action ? (
          <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 12) }]}>
            <ActionButton tone={action.danger ? "danger" : "filled"} title={action.title} busyLabel={action.busyLabel} disabled={action.disabled} busy={action.busy} failed={Boolean(message)} onPress={action.onPress} />
          </View>
        ) : null}
      </View>
    </KeyboardAvoidingView>
  );
}

/** The server's reason a save failed, read out as an alert. */
export function SheetMessage({ text }: { text: string }) {
  const colors = useColors();
  return (
    <View style={[styles.message, { borderColor: colors.destructive }]}>
      <Glyph name="warning" size={16} color={colors.destructive} />
      <Text variant="footnote" color="destructive" accessibilityRole="alert" style={styles.fill}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  sheet: { flex: 1, marginTop: -24, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, overflow: "hidden" },
  content: { paddingHorizontal: space.screen, paddingTop: 20, paddingBottom: 24, gap: 14 },
  message: { flexDirection: "row", alignItems: "flex-start", gap: 8, borderWidth: 1, borderRadius: 16, borderCurve: "continuous", padding: 12 },
  bar: { paddingHorizontal: space.screen, paddingTop: 10 },
});
