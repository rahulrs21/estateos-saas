import { formatLeadDate } from "@estateos/shared/leads";
import type { MobileLeadDetail } from "@estateos/shared/mobile";
import { minTouchTarget, spacing } from "@estateos/shared/tokens";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";

import { Icon } from "@/design/icon";
import { Text } from "@/design/text";
import { useTheme } from "@/design/theme";
import { followUpState } from "@/lib/dates";

import { FollowUpBadge } from "./lead-badges";

type FollowUp = MobileLeadDetail["followUps"][number];

/**
 * One follow-up on a lead. A pending one has a round button that completes it, like ticking a
 * to-do; completed and cancelled ones are kept, quieter, for the record.
 */
export function FollowUpRow({ followUp, onComplete, completing = false }: {
  followUp: FollowUp;
  /** Leave out when the follow-up cannot be completed here (archived lead). */
  onComplete?: () => void;
  completing?: boolean;
}) {
  const { colors } = useTheme();
  const pending = followUp.status === "PENDING";
  const state = pending ? followUpState(followUp.dueAt) : null;
  const when = formatLeadDate(followUp.dueAt, true);
  const details = [when, followUp.assignee].filter(Boolean).join(" · ");
  const statusText = followUp.status === "COMPLETED" ? "Completed" : followUp.status === "CANCELLED" ? "Cancelled" : null;

  return (
    <View style={styles.row}>
      {pending && onComplete ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Complete follow-up: ${followUp.title}`}
          accessibilityState={{ busy: completing, disabled: completing }}
          disabled={completing}
          hitSlop={8}
          onPress={onComplete}
          style={({ pressed }) => [styles.check, pressed ? styles.pressed : null]}
        >
          {completing
            ? <ActivityIndicator size="small" color={colors.primary} />
            : <View style={[styles.circle, { borderColor: state === "overdue" ? colors.destructive : colors.input }]} />}
        </Pressable>
      ) : (
        <View style={styles.check} accessibilityElementsHidden importantForAccessibility="no">
          <Icon name={followUp.status === "COMPLETED" ? "checkCircle" : "clock"} size={22} color={followUp.status === "COMPLETED" ? colors.primary : colors.mutedForeground} />
        </View>
      )}
      <View style={styles.body} accessible accessibilityLabel={[followUp.title, details, statusText ?? (state === "overdue" ? "overdue" : state === "today" ? "due today" : null)].filter(Boolean).join(", ")}>
        <Text
          numberOfLines={2}
          tone={pending ? "default" : "muted"}
          style={followUp.status === "COMPLETED" ? styles.done : null}
        >
          {followUp.title}
        </Text>
        <Text variant="footnote" tone="muted" numberOfLines={1}>{details}</Text>
      </View>
      {state && state !== "upcoming" ? <FollowUpBadge state={state} /> : statusText ? <Text variant="caption" tone="muted">{statusText}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: spacing[3], minHeight: minTouchTarget + 10, paddingEnd: spacing[4], paddingVertical: spacing[2] },
  check: { width: minTouchTarget + 8, minHeight: minTouchTarget, alignItems: "center", justifyContent: "center" },
  circle: { width: 22, height: 22, borderRadius: 11, borderWidth: 2 },
  pressed: { opacity: 0.6 },
  body: { flex: 1, gap: 2, minWidth: 0 },
  done: { textDecorationLine: "line-through" },
});
