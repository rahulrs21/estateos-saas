import { router, useLocalSearchParams } from "expo-router";
import { ScrollView, StyleSheet } from "react-native";

import { Glyph } from "@/components/ui/glyph";
import { GroupedSection } from "@/components/ui/grouped-section";
import { ListRow } from "@/components/ui/list-row";
import { LEAD_QUICK_FILTERS, quickFilterFrom, type LeadQuickFilter } from "@/features/leads/leads-model";
import { useColors } from "@/theme";
import { space } from "@/theme/tokens";

/**
 * Leads' filter on Android, where the native header menu does not exist (iPhone shows a UIMenu
 * from the same choices). Picking one returns to Leads with it applied.
 */
export default function LeadFilterSheet() {
  const colors = useColors();
  const current = quickFilterFrom(useLocalSearchParams<{ current?: string }>().current);
  const choices: { value: LeadQuickFilter; label: string }[] = [{ value: null, label: "All Leads" }, ...LEAD_QUICK_FILTERS];
  return (
    <ScrollView contentContainerStyle={styles.content} style={{ backgroundColor: colors.groupedBackground }}>
      <GroupedSection>
        {choices.map(choice => {
          const selected = choice.value === current;
          return (
            <ListRow
              key={choice.label}
              title={choice.label}
              accessory="none"
              trailing={selected ? <Glyph name="checkmark" size={17} color={colors.tint} weight="semibold" /> : undefined}
              accessibilityLabel={selected ? `${choice.label}, selected` : choice.label}
              onPress={() => router.dismissTo({ pathname: "/leads", params: { filter: choice.value ?? "" } })}
            />
          );
        })}
      </GroupedSection>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.screen },
});
