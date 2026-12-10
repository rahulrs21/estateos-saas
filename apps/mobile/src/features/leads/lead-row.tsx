import type { MobileLeadSummary } from "@estateos/shared/mobile";
import { spacing } from "@estateos/shared/tokens";
import { memo } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { Avatar } from "@/design/avatar";
import { Skeleton } from "@/design/skeleton";
import { Text } from "@/design/text";
import { useTheme } from "@/design/theme";
import { compactTime, followUpState } from "@/lib/dates";

import { FollowUpBadge, PriorityBadge, StagePill } from "./lead-badges";

/** One lead in the list: who, what they want, where they stand, and who has them. */
export const LeadRow = memo(function LeadRow({ lead, onPress, now }: { lead: MobileLeadSummary; onPress: (id: string) => void; now: Date }) {
  const { colors } = useTheme();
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

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint="Opens the lead"
      onPress={() => onPress(lead.id)}
      style={({ pressed }) => [styles.row, { backgroundColor: pressed ? colors.muted : colors.background }]}
    >
      <Avatar name={lead.name} size={44} />
      <View style={styles.body}>
        <View style={styles.line}>
          <Text variant="headline" numberOfLines={1} style={styles.name}>{lead.name}</Text>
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
    </Pressable>
  );
});

export function LeadRowSkeleton() {
  return (
    <View style={styles.row} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Skeleton width={44} height={44} rounded={22} />
      <View style={styles.body}>
        <Skeleton width="55%" height={15} />
        <Skeleton width="75%" height={12} />
        <Skeleton width="35%" height={18} rounded={9} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: spacing[3], paddingHorizontal: spacing[4], paddingVertical: spacing[3] },
  body: { flex: 1, gap: 5, minWidth: 0 },
  line: { flexDirection: "row", alignItems: "baseline", gap: spacing[2] },
  name: { flex: 1 },
  badges: { flexDirection: "row", alignItems: "center", gap: spacing[1] + 2, marginTop: 2 },
  spacer: { flex: 1 },
  assignee: { maxWidth: "40%" },
});
