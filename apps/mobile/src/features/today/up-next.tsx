import type { MobileTask } from "@estateos/shared/mobile";
import { router } from "expo-router";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";

import { IconTile } from "@/components/ui/avatar";
import { GroupedSection } from "@/components/ui/grouped-section";
import { ListRow } from "@/components/ui/list-row";
import { Text } from "@/components/ui/text";
import { useColors } from "@/theme";
import { PRESSED_OPACITY, size } from "@/theme/tokens";

import { upNextRows } from "./today-model";

export interface UpNextProps {
  tasks: readonly MobileTask[] | undefined;
  loading: boolean;
  /** Why the tasks did not load, with a retry. */
  error: { message: string; retry: () => void } | null;
  now: Date;
}

/** "Up Next" and "See All" (Agenda), then the soonest tasks as Settings-style rows. */
export function UpNext({ tasks, loading, error, now }: UpNextProps) {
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
            subtitle="Nothing is due. A good moment to reach out to new leads."
            subtitleVariant="footnote"
            onPress={() => router.push("/leads")}
          />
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
