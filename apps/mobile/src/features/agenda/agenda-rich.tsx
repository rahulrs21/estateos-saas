import { router } from "expo-router";
import { useState, type ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, View, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";

import { Glyph } from "@/components/ui/glyph";
import { PressScale } from "@/components/ui/press-scale";
import { Text } from "@/components/ui/text";
import { cardEdge, useColors, useScheme } from "@/theme";
import { radius, size, type ColorToken } from "@/theme/tokens";

import { weekDays, type AgendaRow } from "./agenda-model";

/** How far ahead the strip pages: this week and the next eleven. */
export const AGENDA_WEEKS = 12;

/**
 * The week strip on the green header: Monday to Sunday, the chosen day in a white circle, today
 * with a dot under it. Swipe for later weeks; Overdue covers the past.
 */
export function HeroWeekStrip({ now, selected, onSelect, onWeekChange }: {
  now: Date; selected: number; onSelect: (day: number) => void; onWeekChange: (week: number) => void;
}) {
  const colors = useColors();
  const [width, setWidth] = useState(0);
  const settle = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (width > 0) onWeekChange(Math.round(event.nativeEvent.contentOffset.x / width));
  };
  return (
    <View onLayout={event => setWidth(event.nativeEvent.layout.width)} accessibilityRole="tablist" accessibilityLabel="Day" style={styles.strip}>
      {width > 0 ? (
        <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} onMomentumScrollEnd={settle}>
          {Array.from({ length: AGENDA_WEEKS }, (_, week) => (
            <View key={week} style={[styles.week, { width }]}>
              {weekDays(now, week).map(day => {
                const isSelected = day.day === selected;
                return (
                  <Pressable
                    key={day.day}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: isSelected }}
                    accessibilityLabel={day.isToday ? `Today, ${day.label}` : day.label}
                    onPress={() => onSelect(day.day)}
                    style={[styles.day, isSelected ? styles.daySelected : null]}
                  >
                    <Text variant="caption2" weight="600" style={{ color: isSelected ? colors.heroEnd : colors.onHeroMuted }}>{day.dow}</Text>
                    <Text allowFontScaling={false} style={[styles.date, { color: isSelected ? colors.heroEnd : colors.onHero, fontWeight: isSelected || day.isToday ? "700" : "500" }]}>{day.date}</Text>
                    <View style={[styles.todayDot, { backgroundColor: day.isToday ? (isSelected ? colors.heroEnd : colors.onHero) : "transparent" }]} />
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

/** A section title with a count badge ("Overdue 3"). */
export function AgendaHeading({ title, count, color = "label" }: { title: string; count?: number; color?: ColorToken }) {
  const colors = useColors();
  return (
    <View style={styles.heading}>
      <Text variant="title3" color={color} accessibilityRole="header">{title}</Text>
      {count ? (
        <View style={[styles.badge, { backgroundColor: color === "destructive" ? colors.destructive : colors.circleFill }]}>
          <Text variant="caption" weight="700" style={{ color: color === "destructive" ? "#FFFFFF" : colors.tint }}>{count}</Text>
        </View>
      ) : null}
    </View>
  );
}

/** A task as its own card: the circle completes it, the rest opens the lead. */
export function TaskCard({ row, onComplete, done = false, doneSubtitle }: { row: AgendaRow; onComplete?: () => void; done?: boolean; doneSubtitle?: string }) {
  const colors = useColors();
  const dark = useScheme() === "dark";
  const body = (
    <View style={styles.text}>
      <Text variant="headline" color={done ? "secondaryLabel" : "label"} numberOfLines={2}>{row.title}</Text>
      <Text variant="subhead" color="secondaryLabel" numberOfLines={1}>{done ? doneSubtitle : row.subtitle}</Text>
      {done ? null : (
        <View style={[styles.when, { backgroundColor: row.overdue ? `${colors.destructive}1F` : colors.circleFill }]}>
          <Glyph name="clock" size={12} color={row.overdue ? colors.overdueText : colors.tint} />
          <Text variant="footnote" weight="600" color={row.overdue ? "overdueText" : "tint"}>{row.when}</Text>
        </View>
      )}
    </View>
  );
  return (
    <View style={[styles.card, { backgroundColor: colors.surface }, cardEdge(colors, dark ? null : styles.shadow), done ? styles.doneCard : null]}>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: done, disabled: done }}
        accessibilityLabel={done ? `${row.title}, done` : `Mark done: ${row.title}`}
        disabled={done || !onComplete}
        onPress={onComplete}
        hitSlop={10}
        style={styles.check}
      >
        <Glyph name={done ? "checkCircle" : "circle"} size={26} color={done ? colors.tint : colors.chevron} weight="light" />
      </Pressable>
      {row.href && !done ? (
        <PressScale
          scaleTo={0.98}
          accessibilityRole="button"
          accessibilityLabel={[row.title, row.subtitle, row.overdue ? `overdue since ${row.when}` : row.when].join(", ")}
          accessibilityHint="Opens the lead"
          onPress={() => router.push(row.href!)}
          style={styles.flex}
        >
          <View style={styles.bodyRow}>
            {body}
            <View style={[styles.arrow, { backgroundColor: colors.circleFill }]}><Glyph name="arrowRight" size={13} color={colors.tint} weight="semibold" /></View>
          </View>
        </PressScale>
      ) : (
        <View style={styles.flex} accessible accessibilityLabel={[row.title, done ? doneSubtitle : row.subtitle, done ? null : row.when].filter(Boolean).join(", ")}>{body}</View>
      )}
    </View>
  );
}

/** The chosen day with nothing due: a soft mint card. */
export function EmptyDay({ message, children }: { message: string; children?: ReactNode }) {
  const colors = useColors();
  return (
    <View style={[styles.empty, { backgroundColor: colors.circleFill }]}>
      <View style={[styles.emptyIcon, { backgroundColor: colors.surface }]}><Glyph name="calendarFill" size={22} color={colors.tint} /></View>
      <Text variant="headline">No Events</Text>
      <Text variant="subhead" color="secondaryLabel" style={styles.center}>{message}</Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  strip: { marginHorizontal: -8 },
  placeholder: { height: 64 },
  week: { flexDirection: "row", paddingHorizontal: 8 },
  day: { flex: 1, alignItems: "center", gap: 4, paddingVertical: 8, borderRadius: 18, minHeight: size.touch },
  daySelected: { backgroundColor: "#FFFFFF" },
  date: { fontSize: 19, lineHeight: 23 },
  todayDot: { width: 5, height: 5, borderRadius: 2.5 },
  heading: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 4, marginTop: 4 },
  badge: { minWidth: 24, minHeight: 22, paddingVertical: 2, borderRadius: 11, paddingHorizontal: 7, alignItems: "center", justifyContent: "center" },
  card: { flexDirection: "row", alignItems: "flex-start", gap: 12, borderRadius: radius.photoCard, borderCurve: "continuous", padding: 14 },
  shadow: { shadowColor: "#102A34", shadowOpacity: 0.06, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 1 },
  doneCard: { opacity: 0.85 },
  check: { width: 28, height: 28, alignItems: "center", justifyContent: "center", marginTop: 1 },
  flex: { flex: 1, minWidth: 0 },
  bodyRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  text: { flex: 1, minWidth: 0, gap: 3 },
  when: { alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 5, borderRadius: radius.pill, paddingHorizontal: 9, paddingVertical: 4, marginTop: 4 },
  arrow: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  empty: { borderRadius: radius.photoCard, borderCurve: "continuous", padding: 22, alignItems: "center", gap: 6 },
  emptyIcon: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", marginBottom: 4 },
  center: { textAlign: "center" },
});
