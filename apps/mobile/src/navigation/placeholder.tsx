import { router, type Href } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { useColors } from "@/theme";
import { hairline, radius, separatorInset, size, space, type } from "@/theme/tokens";

export type PlaceholderLink =
  | { label: string; href: Href }
  | { label: string; onPress: () => void; destructive?: boolean };

/**
 * Temporary: stands in for a screen until it is built from the design (step 3), and lists where
 * the screen leads, so the navigation can be checked on a phone. Removed screen by screen.
 */
export function Placeholder({ name, links = [] }: { name: string; links?: PlaceholderLink[] }) {
  const colors = useColors();
  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ backgroundColor: colors.groupedBackground }} contentContainerStyle={styles.content}>
      <Text style={[type.footnote, styles.note, { color: colors.secondaryLabel }]}>{name}: being rebuilt from the new design.</Text>
      {links.length ? (
        <View style={[styles.group, { backgroundColor: colors.surface }]}>
          {links.map((link, index) => (
            <Pressable
              key={link.label}
              accessibilityRole="button"
              onPress={() => ("href" in link ? router.push(link.href) : link.onPress())}
              style={({ pressed }) => [styles.row, pressed ? { backgroundColor: colors.rowPressed } : null]}
            >
              <Text style={[type.body, { color: "destructive" in link && link.destructive ? colors.destructive : colors.tint }]}>{link.label}</Text>
              {index < links.length - 1 ? <View style={[styles.separator, { backgroundColor: colors.separator }]} /> : null}
            </Pressable>
          ))}
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.screen, gap: space.groupGap },
  note: { paddingHorizontal: space.rowHorizontal },
  group: { borderRadius: radius.group, borderCurve: "continuous", overflow: "hidden" },
  row: { minHeight: size.rowMin, justifyContent: "center", paddingVertical: space.rowVertical, paddingHorizontal: space.rowHorizontal },
  separator: { position: "absolute", left: separatorInset.plain, right: 0, bottom: 0, height: hairline },
});
