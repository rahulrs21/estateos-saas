import { BlurView } from "expo-blur";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Monogram } from "@/components/ui/avatar";
import { Glyph } from "@/components/ui/glyph";
import { Text } from "@/components/ui/text";
import { useColors, useScheme } from "@/theme";
import { hairline, PRESSED_OPACITY, size } from "@/theme/tokens";

/**
 * Chat's bar, as in Messages: back with the inbox's unread count, the person's 46 pt avatar and
 * name in the middle (tap for their lead, or the conversation's details), and call on the right.
 * Translucent over the thread; taller than a native bar, so the screen draws it.
 */
export function ChatHeader({ title, initials, unread, onBack, onOpenPerson, personHint, onCall }: {
  title: string;
  initials: string | null;
  unread: number;
  onBack: () => void;
  onOpenPerson: () => void;
  personHint: string;
  onCall: (() => void) | null;
}) {
  const colors = useColors();
  const scheme = useScheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.bar, { paddingTop: insets.top + 4, borderBottomColor: colors.separator }]}>
      <BlurView intensity={40} tint={scheme === "dark" ? "dark" : "light"} style={StyleSheet.absoluteFill} />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.tabBarBg }]} />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={unread > 0 ? `Inbox, ${unread} unread` : "Inbox"}
        onPress={onBack}
        hitSlop={6}
        style={({ pressed }) => [styles.side, styles.back, pressed ? styles.pressed : null]}
      >
        <Glyph name="back" size={22} color={colors.tint} weight="semibold" />
        {unread > 0 ? (
          <View style={[styles.badge, { backgroundColor: colors.tint }]}>
            <Text variant="footnote" weight="600" allowFontScaling={false} style={{ color: colors.onTint }}>{unread > 99 ? "99+" : unread}</Text>
          </View>
        ) : null}
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={title}
        accessibilityHint={personHint}
        onPress={onOpenPerson}
        style={({ pressed }) => [styles.person, pressed ? styles.pressed : null]}
      >
        <Monogram initials={initials} size={size.chatAvatar} tone={initials ? "large" : "list"} />
        <View style={styles.name}>
          <Text variant="caption" numberOfLines={1} style={styles.shrink}>{title}</Text>
          <Glyph name="chevronRight" size={9} color={colors.secondaryLabel} weight="semibold" />
        </View>
      </Pressable>
      <View style={[styles.side, styles.right]}>
        {onCall ? (
          <Pressable accessibilityRole="button" accessibilityLabel={`Call ${title}`} onPress={onCall} hitSlop={6} style={({ pressed }) => [styles.call, pressed ? styles.pressed : null]}>
            <Glyph name="phone" size={22} color={colors.tint} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", alignItems: "flex-start", paddingHorizontal: 8, paddingBottom: 8, borderBottomWidth: hairline, overflow: "hidden" },
  side: { width: 60, height: size.touch },
  back: { flexDirection: "row", alignItems: "center", gap: 2, paddingLeft: 4 },
  badge: { minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, alignItems: "center", justifyContent: "center", marginLeft: 4 },
  person: { flex: 1, alignItems: "center", gap: 3 },
  name: { flexDirection: "row", alignItems: "center", gap: 2, maxWidth: "100%" },
  shrink: { flexShrink: 1 },
  right: { alignItems: "flex-end", justifyContent: "center" },
  call: { width: size.touch, height: size.touch, alignItems: "flex-end", justifyContent: "center", paddingRight: 10 },
  pressed: { opacity: PRESSED_OPACITY },
});
