import { memo } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { Monogram } from "@/components/ui/avatar";
import { Glyph } from "@/components/ui/glyph";
import { Text } from "@/components/ui/text";
import { useColors } from "@/theme";
import { hairline, size } from "@/theme/tokens";

import { inboxRowLabel, type InboxRowView } from "./inbox-model";

/**
 * A Mail-style row: the unread dot in its own column, a 48 pt avatar, the name (semibold when
 * unread), time and chevron, a two-line preview, then the channel. The hairline starts at the text.
 */
export const InboxRow = memo(function InboxRow({ row, onPress }: { row: InboxRowView; onPress: (id: string) => void }) {
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={inboxRowLabel(row)}
      onPress={() => onPress(row.id)}
      style={({ pressed }) => [styles.row, { backgroundColor: pressed ? colors.rowPressed : colors.surface }]}
    >
      <View style={styles.dotColumn}>
        {row.unread ? <View style={[styles.dot, { backgroundColor: colors.tint }]} /> : null}
      </View>
      <Monogram initials={row.initials} size={size.inboxAvatar} tone={row.initials ? "large" : "list"} />
      <View style={[styles.text, { borderBottomColor: colors.separator }]}>
        <View style={styles.top}>
          <Text variant="body" weight={row.unread ? "600" : "400"} numberOfLines={1} style={styles.shrink}>{row.title}</Text>
          <View style={styles.time}>
            <Text variant="subhead" color="secondaryLabel">{row.time}</Text>
            <Glyph name="chevronRight" size={12} color={colors.chevron} weight="semibold" />
          </View>
        </View>
        {row.preview ? <Text variant="subhead" color="secondaryLabel" numberOfLines={2} style={styles.preview}>{row.preview}</Text> : null}
        <Text variant="footnote" color="secondaryLabel" numberOfLines={1}>
          <Text variant="footnote" weight="500" color={row.channel.color}>{row.channel.label}</Text>
          {row.detail ? ` · ${row.detail}` : ""}
        </Text>
      </View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: 10, paddingTop: 10, paddingLeft: 6, paddingRight: 16, minHeight: size.touch },
  dotColumn: { width: 12, alignItems: "center", paddingTop: 20 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  text: { flex: 1, minWidth: 0, gap: 1, paddingBottom: 10, borderBottomWidth: hairline },
  top: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", gap: 8 },
  shrink: { flexShrink: 1 },
  time: { flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 0 },
  preview: { lineHeight: 20 },
});
