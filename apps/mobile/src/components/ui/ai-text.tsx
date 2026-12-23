import { StyleSheet, View } from "react-native";

import { useColors } from "@/theme";

import { Text } from "./text";

/** A titled list of short lines written by the AI ("Questions to ask"); nothing when it is empty. */
export function AiList({ title, items }: { title: string; items: readonly string[] }) {
  const colors = useColors();
  if (!items.length) return null;
  return (
    <View style={styles.block}>
      <Text variant="footnote" weight="600" color="secondaryLabel" accessibilityRole="header">{title}</Text>
      {items.map((item, index) => (
        <View key={`${index}-${item}`} style={styles.line}>
          <View style={[styles.dot, { backgroundColor: colors.tint }]} />
          <Text variant="subhead" style={styles.text}>{item}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: 8 },
  line: { flexDirection: "row", gap: 10 },
  dot: { width: 6, height: 6, borderRadius: 3, marginTop: 7 },
  text: { flex: 1, minWidth: 0 },
});
