import { leadInitials } from "@estateos/shared/leads";
import type { MobileTask, QuietLead } from "@estateos/shared/mobile";
import { router } from "expo-router";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";

import { IconTile, Monogram } from "@/components/ui/avatar";
import { GroupedSection } from "@/components/ui/grouped-section";
import { ListRow } from "@/components/ui/list-row";
import { Text } from "@/components/ui/text";
import { useColors } from "@/theme";
import { PRESSED_OPACITY, size } from "@/theme/tokens";

import { quietLine, upNextRows } from "./today-model";

export interface UpNextProps {
  tasks: readonly MobileTask[] | undefined;
  loading: boolean;
  /** Why the tasks did not load, with a retry. */
  error: { message: string; retry: () => void } | null;
  now: Date;
  /** Shown when nothing is due: open leads nobody has touched for two weeks. */
  quiet: readonly QuietLead[];
}

/** "Up Next" and "See All" (Agenda), then the soonest tasks as Settings-style rows, or the leads gone quiet when nothing is due. */
export function UpNext({ tasks, loading, error, now, quiet }: UpNextProps) {
  const colors = useColors();
  const rows = tasks ? upNextRows(tasks, now) : [];
  return (
    <View style={styles.section}>
      <View style={styles.heading}>
        <Text variant="title2" accessibilityRole="header" style={styles.title}>Up Next</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="See all in Agenda"
          onPress={() => router.push("/agenda")}
          hitSlop={8}
          style={({ pressed }) => [styles.seeAll, pressed ? { opacity: PRESSED_OPACITY } : null]}
        >
          <Text variant="body" color="tint">See All</Text>
        </Pressable>
      </View>
      {error ? (
        <GroupedSection footer={error.message}>
          <ListRow title="Try Again" titleColor="tint" accessory="none" onPress={error.retry} />
        </GroupedSection>
      ) : loading && !tasks ? (
        <GroupedSection>
          <View style={styles.loading} accessible accessibilityLabel="Loading tasks"><ActivityIndicator color={colors.secondaryLabel} /></View>
        </GroupedSection>
      ) : rows.length === 0 ? (
        <GroupedSection>
          <ListRow
            leading={<IconTile symbol="checkCircle" color="green" size={30} />}
            title="All caught up"
            subtitle={quiet.length ? "Nothing is due. These leads have gone quiet." : "Nothing is due. A good moment to reach out to new leads."}
            subtitleVariant="footnote"
            onPress={quiet.length ? undefined : () => router.push("/leads")}
          />
          {quiet.map(lead => (
            <ListRow
              key={lead.id}
              leading={<Monogram initials={leadInitials(lead.name) || null} size={30} />}
              title={lead.name}
              subtitle={quietLine(lead)}
              subtitleVariant="footnote"
              onPress={() => router.push({ pathname: "/lead/[leadId]", params: { leadId: lead.id } })}
            />
          ))}
        </GroupedSection>
      ) : (
        <GroupedSection separatorInset={58}>
          {rows.map(row => (
            <ListRow
              key={row.key}
              leading={<IconTile symbol={row.symbol} color={row.tile} size={30} />}
              title={row.title}
              subtitle={row.subtitle}
              subtitleVariant="footnote"
              subtitleColor={row.overdue ? "overdueText" : "secondaryLabel"}
              onPress={() => router.push(row.href)}
            />
          ))}
        </GroupedSection>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 8 },
  heading: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", paddingTop: 4, paddingHorizontal: 4 },
  title: { letterSpacing: -0.22 },
  seeAll: { minHeight: size.touch, justifyContent: "center" },
  loading: { minHeight: 64, alignItems: "center", justifyContent: "center" },
});
