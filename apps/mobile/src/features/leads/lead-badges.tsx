import { leadPriorityLabels, type LeadStatus } from "@estateos/shared/leads";
import { leadStatusDots, radius, spacing } from "@estateos/shared/tokens";
import { StyleSheet, View } from "react-native";

import { Icon } from "@/design/icon";
import { Text } from "@/design/text";
import { useTheme } from "@/design/theme";
import type { FollowUpState } from "@/lib/dates";

/** The stage with its pipeline colour, as on the web's lead list. */
export function StagePill({ status, name, large = false }: { status: LeadStatus; name: string; large?: boolean }) {
  const { scheme } = useTheme();
  const color = leadStatusDots[status];
  return (
    <View style={[styles.pill, large ? styles.large : null, { backgroundColor: `${color}${scheme === "dark" ? "33" : "1f"}` }]}>
      <View style={[styles.dot, { backgroundColor: color }]} />
      <Text variant={large ? "footnote" : "caption"} weight="700" numberOfLines={1}>{name}</Text>
    </View>
  );
}

/** Only High and Urgent are worth a badge in a list; Normal and Low stay quiet. */
export function PriorityBadge({ priority, always = false }: { priority: keyof typeof leadPriorityLabels; always?: boolean }) {
  const { colors, tiles } = useTheme();
  if (!always && priority !== "HIGH" && priority !== "URGENT") return null;
  const tone = priority === "URGENT" ? tiles.rose : priority === "HIGH" ? tiles.amber : { bg: colors.muted, fg: colors.mutedForeground };
  return (
    <View style={[styles.pill, { backgroundColor: tone.bg }]}>
      <Text variant="caption" weight="600" style={{ color: tone.fg }} numberOfLines={1}>{leadPriorityLabels[priority]}</Text>
    </View>
  );
}

const FOLLOW_UP_LABELS: Record<FollowUpState, string> = { overdue: "Overdue", today: "Due today", upcoming: "Follow-up" };

export function FollowUpBadge({ state }: { state: FollowUpState }) {
  const { tiles } = useTheme();
  const tone = state === "overdue" ? tiles.rose : state === "today" ? tiles.amber : tiles.blue;
  return (
    <View style={[styles.pill, { backgroundColor: tone.bg }]}>
      <Icon name="clock" size={11} color={tone.fg} />
      <Text variant="caption" weight="600" style={{ color: tone.fg }} numberOfLines={1}>{FOLLOW_UP_LABELS[state]}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: { flexDirection: "row", alignItems: "center", gap: 5, borderRadius: radius.full, paddingHorizontal: spacing[2], paddingVertical: 3, maxWidth: 180 },
  large: { paddingHorizontal: spacing[3], paddingVertical: 6, maxWidth: 240 },
  dot: { width: 7, height: 7, borderRadius: 4 },
});
