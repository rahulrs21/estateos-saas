import { ScrollView, StyleSheet, View } from "react-native";

import { PressScale } from "@/components/ui/press-scale";
import { Glyph } from "@/components/ui/glyph";
import { Text } from "@/components/ui/text";
import { useColors } from "@/theme";

/**
 * Recent searches under the search field, while it is focused and empty: a tap searches again,
 * Clear forgets them. Nothing is shown when there are none.
 */
export function RecentSearchChips({ terms, onPick, onClear }: { terms: readonly string[]; onPick: (term: string) => void; onClear: () => void }) {
  const colors = useColors();
  if (!terms.length) return null;
  return (
    <View style={styles.wrap}>
      <View style={styles.head}>
        <Text variant="sectionHeader" color="secondaryLabel" accessibilityRole="header">RECENT SEARCHES</Text>
        <PressScale accessibilityRole="button" accessibilityLabel="Clear recent searches" onPress={onClear} hitSlop={10}>
          <Text variant="subhead" weight="600" color="tint">Clear</Text>
        </PressScale>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.row}>
        {terms.map(term => (
          <PressScale
            key={term}
            accessibilityRole="button"
            accessibilityLabel={`Search ${term}`}
            onPress={() => onPick(term)}
            style={[styles.chip, { backgroundColor: colors.surface }]}
          >
            <Glyph name="clock" size={14} color={colors.secondaryLabel} />
            <Text variant="subhead" numberOfLines={1} style={styles.term}>{term}</Text>
          </PressScale>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10, paddingBottom: 14 },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 4 },
  row: { gap: 8 },
  chip: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 38, paddingVertical: 4, borderRadius: 19, paddingHorizontal: 14 },
  term: { maxWidth: 180 },
});
