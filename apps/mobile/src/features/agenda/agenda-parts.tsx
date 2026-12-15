import { router } from "expo-router";
import { useState, type ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, View, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";

import { Glyph } from "@/components/ui/glyph";
import { GroupedSection } from "@/components/ui/grouped-section";
import { Text } from "@/components/ui/text";
import { useColors } from "@/theme";
import { radius, size, type ColorToken } from "@/theme/tokens";

import { weekDays, type AgendaRow } from "./agenda-model";

/** How far ahead the strip pages: this week and the next eleven. */
export const AGENDA_WEEKS = 12;

/**
 * The week strip: Monday to Sunday, today in red, the selected day circled black. Swipe for later
 * weeks; Overdue covers the past.
 */
export function WeekStrip({ now, selected, onSelect, onWeekChange }: {
  now: Date; selected: number; onSelect: (day: number) => void; onWeekChange: (week: number) => void;
}) {
  const colors = useColors();
  const [width, setWidth] = useState(0);
  const settle = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (width > 0) onWeekChange(Math.round(event.nativeEvent.contentOffset.x / width));
  };
  return (
    <View style={[styles.strip, { backgroundColor: colors.surface }]} onLayout={event => setWidth(event.nativeEvent.layout.width)} accessibilityRole="tablist" accessibilityLabel="Day">
      {width > 0 ? (
        <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} onMomentumScrollEnd={settle}>
          {Array.from({ length: AGENDA_WEEKS }, (_, week) => (
            <View key={week} style={[styles.week, { width }]}>
              {weekDays(now, week).map(day => {
                const isSelected = day.day === selected;
                const fill = isSelected ? (day.isToday ? colors.destructive : colors.selectedDay) : "transparent";
                const ink = isSelected ? (day.isToday ? "#FFFFFF" : colors.onSelectedDay) : day.isToday ? colors.destructive : colors.label;
                return (
                  <Pressable
                    key={day.day}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: isSelected }}
                    accessibilityLabel={day.isToday ? `Today, ${day.label}` : day.label}
                    onPress={() => onSelect(day.day)}
                    style={styles.day}
                  >
                    <Text variant="caption2" weight="600" color="secondaryLabel">{day.dow}</Text>
                    <View style={[styles.circle, { backgroundColor: fill }]}>
                      <Text allowFontScaling={false} style={{ fontSize: 19, lineHeight: 23, fontWeight: isSelected || day.isToday ? "600" : "400", color: ink }}>{day.date}</Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          ))}
        </ScrollView>
      ) : <View style={styles.placeholder} />}
    </View>
  );
}

/** A section with a 20 pt heading above its group (Overdue is red). */
export function AgendaSection({ title, color = "label", children }: { title: string; color?: ColorToken; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text variant="title3" color={color} accessibilityRole="header" style={styles.sectionTitle}>{title}</Text>
      {children}
    </View>
  );
}

/** A Reminders-style row: the circle completes it; the rest opens the lead. */
export function TaskRow({ row, onComplete, done = false, doneSubtitle }: {
  row: AgendaRow; onComplete?: () => void; done?: boolean; doneSubtitle?: string;
}) {
  const colors = useColors();
  const body = (
    <View style={styles.text}>
      <Text variant="body" color={done ? "secondaryLabel" : "label"}>{row.title}</Text>
      <Text variant="subhead" color="secondaryLabel" style={styles.line}>{done ? doneSubtitle : row.subtitle}</Text>
      {done ? null : <Text variant="subhead" color={row.overdue ? "overdueText" : "secondaryLabel"} style={styles.line}>{row.when}</Text>}
    </View>
  );
  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: done, disabled: done }}
        accessibilityLabel={done ? `${row.title}, done` : `Mark done: ${row.title}`}
        disabled={done || !onComplete}
        onPress={onComplete}
        hitSlop={9}
        style={styles.check}
      >
        <Glyph name={done ? "checkCircle" : "circle"} size={24} color={done ? colors.tint : colors.chevron} weight="light" />
      </Pressable>
      {row.href && !done ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={[row.title, row.subtitle, row.overdue ? `overdue since ${row.when}` : row.when].join(", ")}
          accessibilityHint="Opens the lead"
          onPress={() => router.push(row.href!)}
          style={({ pressed }) => [styles.grow, pressed ? styles.pressed : null]}
        >
          {body}
        </Pressable>
      ) : <View style={styles.grow} accessible accessibilityLabel={[row.title, done ? doneSubtitle : row.subtitle, done ? null : row.when].filter(Boolean).join(", ")}>{body}</View>}
    </View>
  );
}

/** The selected day with nothing due. */
export function NoEvents({ message }: { message: string }) {
  return (
    <GroupedSection>
      <View style={styles.empty}>
        <Text variant="headline" color="secondaryLabel">No Events</Text>
        <Text variant="subhead" color="secondaryLabel" style={styles.center}>{message}</Text>
      </View>
    </GroupedSection>
  );
}

const styles = StyleSheet.create({
  strip: { borderRadius: radius.group, borderCurve: "continuous", paddingVertical: 10, overflow: "hidden" },
  placeholder: { height: 36 + 6 + 13 },
  week: { flexDirection: "row", paddingHorizontal: 6 },
  day: { flex: 1, alignItems: "center", gap: 6, minHeight: size.touch },
  circle: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  section: { gap: 6 },
  sectionTitle: { marginHorizontal: 16 },
  row: { flexDirection: "row", alignItems: "flex-start", gap: 12, paddingVertical: 12, paddingHorizontal: 16 },
  check: { width: 26, height: 26, alignItems: "center", justifyContent: "center", marginTop: -1 },
  grow: { flex: 1, minWidth: 0 },
  text: { minWidth: 0 },
  line: { marginTop: 1 },
  pressed: { opacity: 0.7 },
  empty: { paddingVertical: 22, paddingHorizontal: 16, alignItems: "center", gap: 4 },
  center: { textAlign: "center" },
});
