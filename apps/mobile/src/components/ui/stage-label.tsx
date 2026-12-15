import type { LeadStatus } from "@estateos/shared/leads";
import { StyleSheet, View } from "react-native";

import { size, stageColors } from "@/theme/tokens";

import { Text } from "./text";

/** An 8 pt dot in the stage's colour, then the stage's name (lists: "● Viewed"). */
export function StageLabel({ status, name }: { status: LeadStatus; name: string }) {
  return (
    <View style={styles.row}>
      <View style={[styles.dot, { backgroundColor: stageColors[status] }]} />
      <Text variant="subhead" color="secondaryLabel" numberOfLines={1}>{name}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 5, flexShrink: 0 },
  dot: { width: size.stageDot, height: size.stageDot, borderRadius: size.stageDot / 2 },
});
