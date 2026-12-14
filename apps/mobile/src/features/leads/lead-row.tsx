import type { MobileLeadSummary } from "@estateos/shared/mobile";
import { spacing } from "@estateos/shared/tokens";
import { memo } from "react";
import { StyleSheet, View } from "react-native";

import { Avatar } from "@/design/avatar";
import { SwipeRow, swipeAccessibility, type SwipeAction } from "@/components/motion/swipe-row";
import { PressScale, Reveal } from "@/design/motion";
import { Skeleton } from "@/design/skeleton";
import { Text } from "@/design/text";
import { elevation, shape, useTheme } from "@/design/theme";
import { compactTime, followUpState } from "@/lib/dates";

import { FollowUpBadge, PriorityBadge, StagePill } from "./lead-badges";

/**
 * One lead on a raised card: who, what they want, where they stand, and who has them. `order`
 * (the row's position) lets the first rows slide in one after another.
 */
export const LeadRow = memo(function LeadRow({ lead, onPress, now, order, swipe }: {
  lead: MobileLeadSummary;
  onPress: (id: string) => void;
  now: Date;
  order?: number;
  /** Actions behind the row: `left` shows when swiping right (call, WhatsApp), `right` when swiping left. */
  swipe?: { left: SwipeAction[]; right: SwipeAction[] };
}) {
  const theme = useTheme();
  const { colors, materials } = theme;
  const followUp = lead.archived ? null : followUpState(lead.followUpAt, now);
  const secondary = lead.interest ?? lead.phone ?? lead.email ?? "No details yet";
  const label = [
    lead.name,
    lead.stage,
    lead.priority === "HIGH" || lead.priority === "URGENT" ? `${lead.priority.toLowerCase()} priority` : null,
    followUp === "overdue" ? "follow-up overdue" : followUp === "today" ? "follow-up due today" : null,
    lead.interest,
    lead.assignee ? `assigned to ${lead.assignee.name}` : "unassigned",
  ].filter(Boolean).join(", ");

  const card = (
    <View style={styles.cell}>
      <SwipeRow left={swipe?.left} right={swipe?.right}>
      <PressScale
        {...swipeAccessibility([...(swipe?.left ?? []), ...(swipe?.right ?? [])])}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint="Opens the lead"
        testID="lead-row"
        scaleTo={0.97}
        onPress={() => onPress(lead.id)}
        style={[styles.card, elevation(theme, 1), { backgroundColor: colors.card, borderColor: materials.glassBorder }]}
      >
        <Avatar name={lead.name} size={46} />
        <View style={styles.body}>
          <View style={styles.line}>
            <Text variant="headline" weight="700" numberOfLines={1} style={styles.name}>{lead.name}</Text>
            <Text variant="caption" tone="muted">{compactTime(lead.createdAt, now)}</Text>
          </View>
          <Text variant="footnote" tone="muted" numberOfLines={1}>{secondary}</Text>
          <View style={styles.badges}>
            <StagePill status={lead.status} name={lead.stage} />
            <PriorityBadge priority={lead.priority} />
            {followUp && followUp !== "upcoming" ? <FollowUpBadge state={followUp} /> : null}
            <View style={styles.spacer} />
            <Text variant="caption" tone="muted" numberOfLines={1} style={styles.assignee}>{lead.assignee?.name ?? "Unassigned"}</Text>
          </View>
        </View>
      </PressScale>
      </SwipeRow>
    </View>
  );
  return order !== undefined && order < 8 ? <Reveal order={order}>{card}</Reveal> : card;
});

export function LeadRowSkeleton() {
  const theme = useTheme();
  return (
    <View style={styles.cell} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={[styles.card, { backgroundColor: theme.colors.card, borderColor: theme.materials.glassBorder }]}>
        <Skeleton width={46} height={46} rounded={23} />
        <View style={styles.body}>
          <Skeleton width="55%" height={15} />
          <Skeleton width="75%" height={12} />
          <Skeleton width="35%" height={18} rounded={9} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  cell: { paddingHorizontal: spacing[4], paddingVertical: 5 },
  card: { flexDirection: "row", gap: spacing[3], padding: spacing[3] + 2, borderRadius: shape.card, borderCurve: "continuous", borderWidth: StyleSheet.hairlineWidth },
  body: { flex: 1, gap: 5, minWidth: 0 },
  line: { flexDirection: "row", alignItems: "baseline", gap: spacing[2] },
  name: { flex: 1 },
  badges: { flexDirection: "row", alignItems: "center", gap: spacing[1] + 2, marginTop: 2 },
  spacer: { flex: 1 },
  assignee: { maxWidth: "40%" },
});
