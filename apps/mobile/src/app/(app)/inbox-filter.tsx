import { router, useLocalSearchParams } from "expo-router";
import { ScrollView, StyleSheet } from "react-native";

import { Glyph } from "@/components/ui/glyph";
import { GroupedSection } from "@/components/ui/grouped-section";
import { ListRow } from "@/components/ui/list-row";
import { INBOX_FILTERS, inboxFilterFrom, type InboxFilterView } from "@/features/inbox/inbox-model";
import { useColors } from "@/theme";
import { space } from "@/theme/tokens";

/** Inbox's Filter on Android, where the native header menu does not exist (iPhone shows a UIMenu). */
export default function InboxFilterSheet() {
  const colors = useColors();
  const current = inboxFilterFrom(useLocalSearchParams<{ current?: string }>().current);
  const choices: { view: InboxFilterView | null; label: string }[] = [{ view: null, label: "No Filter" }, ...INBOX_FILTERS];
  return (
    <ScrollView contentContainerStyle={styles.content} style={{ backgroundColor: colors.groupedBackground }}>
      <GroupedSection>
        {choices.map(choice => {
          const selected = choice.view === current;
          return (
            <ListRow
              key={choice.label}
              title={choice.label}
              accessory="none"
              trailing={selected ? <Glyph name="checkmark" size={17} color={colors.tint} weight="semibold" /> : undefined}
              accessibilityLabel={selected ? `${choice.label}, selected` : choice.label}
              onPress={() => router.dismissTo({ pathname: "/inbox", params: { filter: choice.view ?? "" } })}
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
