import type { AgendaDue } from "@estateos/shared/tasks";
import type { MobileTask } from "@estateos/shared/mobile";
import { minTouchTarget, spacing } from "@estateos/shared/tokens";
import { memo } from "react";
import { StyleSheet, View } from "react-native";

import * as Haptics from "expo-haptics";

import { SwipeRow, swipeAccessibility, type SwipeAction } from "@/components/motion/swipe-row";
import { Icon } from "@/design/icon";
import { PressScale, Reveal } from "@/design/motion";
import { Text } from "@/design/text";
import { elevation, shape, useTheme } from "@/design/theme";
import { dueLabel, relativeDue } from "@/lib/dates";

/** One open task: a round button completes it, the rest opens what it is about. `order` staggers the first rows in. */
export const TaskRow = memo(function TaskRow({ task, due, now, onComplete, onOpen, order }: {
  task: MobileTask;
  due: AgendaDue;
  now: Date;
  onComplete: (task: MobileTask) => void;
  /** Opens the lead the task is about; absent when there is nothing to open on the phone. */
  onOpen?: (task: MobileTask) => void;
  order?: number;
}) {
  const theme = useTheme();
  const { colors, materials, tiles } = theme;
  const overdue = due === "OVERDUE";
  const context = task.kind === "FOLLOW_UP" ? task.leadName ?? "Lead" : task.listing ?? (task.queue ? "Team queue" : "Team task");
  const when = `${dueLabel(task.dueAt, now)} · ${relativeDue(task.dueAt, now)}`;
  const kind = task.kind === "FOLLOW_UP" ? "Follow-up" : task.fromWorkflow ? "Workflow task" : "Task";

  // Swipe right to complete, with a success tick (the round button does the same).
  const done: SwipeAction = {
    key: "complete", label: "Done", icon: "checkCircle", className: "bg-primary", textClassName: "text-primary-foreground", iconColor: colors.primaryForeground,
    onPress: () => {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      onComplete(task);
    },
  };

  const row = (
    <View style={styles.cell}>
      <SwipeRow left={[done]}>
      <View style={[styles.card, elevation(theme, 1), { backgroundColor: colors.card, borderColor: materials.glassBorder }]}>
        <PressScale
          accessibilityRole="button"
          accessibilityLabel={`Complete: ${task.title}`}
          hitSlop={8}
          onPress={() => onComplete(task)}
          scaleTo={0.8}
          style={styles.check}
        >
          <View style={[styles.circle, { borderColor: overdue ? colors.destructive : colors.input }]} />
        </PressScale>
        <PressScale
          {...swipeAccessibility([done])}
          accessibilityRole={onOpen ? "button" : undefined}
          accessibilityLabel={[task.title, kind, context, when, task.queue ? "in the team queue" : null].filter(Boolean).join(", ")}
          accessibilityHint={onOpen ? "Opens the lead" : undefined}
          disabled={!onOpen}
          haptic={Boolean(onOpen)}
          scaleTo={0.98}
          onPress={() => onOpen?.(task)}
          style={styles.body}
        >
          <Text weight="700" numberOfLines={2}>{task.title}</Text>
          <View style={styles.meta}>
            <Icon name={task.kind === "FOLLOW_UP" ? "leads" : task.listing ? "building" : "tasks"} size={13} color={colors.mutedForeground} />
            <Text variant="footnote" tone="muted" numberOfLines={1} style={styles.context}>{context}</Text>
          </View>
          <View style={styles.meta}>
            <Icon name="clock" size={13} color={overdue ? colors.destructive : colors.mutedForeground} />
            <Text variant="caption" weight="600" style={{ color: overdue ? colors.destructive : colors.mutedForeground }} numberOfLines={1}>{when}</Text>
          </View>
          <View style={styles.badges}>
            <View style={[styles.badge, { backgroundColor: task.kind === "FOLLOW_UP" ? tiles.blue.bg : tiles.violet.bg }]}>
              <Text variant="caption" weight="700" style={{ color: task.kind === "FOLLOW_UP" ? tiles.blue.fg : tiles.violet.fg }}>{kind}</Text>
            </View>
            {task.queue ? (
              <View style={[styles.badge, { backgroundColor: tiles.amber.bg }]}>
                <Text variant="caption" weight="700" style={{ color: tiles.amber.fg }}>Team queue</Text>
              </View>
            ) : null}
          </View>
        </PressScale>
        {onOpen ? <Icon name="chevronRight" size={14} color={colors.mutedForeground} /> : null}
      </View>
      </SwipeRow>
    </View>
  );
  return order !== undefined && order < 8 ? <Reveal order={order}>{row}</Reveal> : row;
});

const styles = StyleSheet.create({
  cell: { paddingHorizontal: spacing[4], paddingVertical: 5 },
  card: { flexDirection: "row", alignItems: "center", gap: spacing[2], paddingVertical: spacing[3], paddingEnd: spacing[3], borderRadius: shape.card, borderCurve: "continuous", borderWidth: StyleSheet.hairlineWidth },
  check: { width: minTouchTarget + 4, minHeight: minTouchTarget, alignItems: "center", justifyContent: "center", alignSelf: "flex-start" },
  circle: { width: 24, height: 24, borderRadius: 12, borderWidth: 2 },
  body: { flex: 1, gap: 4, minWidth: 0 },
  meta: { flexDirection: "row", alignItems: "center", gap: spacing[1] + 2 },
  context: { flex: 1 },
  badges: { flexDirection: "row", gap: spacing[1] + 2, marginTop: 2 },
  badge: { borderRadius: 999, paddingHorizontal: spacing[2], paddingVertical: 2 },
});
