import type { MobileLeadSummary } from "@estateos/shared/mobile";
import { memo, useRef, type ComponentRef } from "react";
import { StyleSheet, View } from "react-native";

import { Monogram } from "@/components/ui/avatar";
import { Glyph } from "@/components/ui/glyph";
import { PressScale } from "@/components/ui/press-scale";
import { Text } from "@/components/ui/text";
import { followUpState } from "@/lib/dates";
import { cardEdge, useColors, useScheme } from "@/theme";
import { radius, stageColors } from "@/theme/tokens";

import { rememberCardAvatar } from "./lead-transition";
import { leadRowInitials, leadSubtitle } from "./leads-model";

/** What the card's second line says after the stage: a follow-up that needs attention, else who has the lead. */
export function leadCardNote(lead: MobileLeadSummary, now: Date): { text: string; tone: "overdue" | "today" | "plain" } {
  const state = lead.archived ? null : followUpState(lead.followUpAt, now);
  if (state === "overdue") return { text: "Follow-up overdue", tone: "overdue" };
  if (state === "today") return { text: "Follow-up today", tone: "today" };
  return { text: lead.assignee?.name ?? "Unassigned", tone: "plain" };
}

/**
 * A lead in the rich look: its own soft card with a mint avatar, the name (a red flag when urgent),
 * budget · where, a tinted stage pill, and a follow-up that needs attention, or who has the lead.
 */
export const LeadCard = memo(function LeadCard({ lead, now, onPress, onLongPress, actions }: {
  lead: MobileLeadSummary; now: Date; onPress: (leadId: string) => void;
  /** A long press: Quick Look (a preview and what can be done). */
  onLongPress?: (lead: MobileLeadSummary) => void;
  /** The card's swipe actions, offered to screen readers too (they cannot swipe). */
  actions?: { name: string; label: string; run: () => void }[];
}) {
  const colors = useColors();
  const dark = useScheme() === "dark";
  const urgent = lead.priority === "URGENT";
  const subtitle = leadSubtitle(lead);
  const note = leadCardNote(lead, now);
  const stage = stageColors[lead.status];
  const avatar = useRef<ComponentRef<typeof View>>(null);
  // Where the avatar is as the finger lands, so Lead detail can bring it along (lead-transition).
  const locate = () => avatar.current?.measureInWindow((x, y, width) => { if (width) rememberCardAvatar(lead.id, { x, y, size: width }); });
  return (
    <PressScale
      scaleTo={0.98}
      accessibilityRole="button"
      accessibilityLabel={[lead.name, urgent ? "urgent" : null, subtitle, lead.stage, note.text].filter(Boolean).join(", ")}
      onPressIn={locate}
      onPress={() => onPress(lead.id)}
      onLongPress={onLongPress ? () => onLongPress(lead) : undefined}
      accessibilityActions={actions?.map(action => ({ name: action.name, label: action.label }))}
      onAccessibilityAction={event => actions?.find(action => action.name === event.nativeEvent.actionName)?.run()}
      style={[styles.card, { backgroundColor: colors.surface }, cardEdge(colors, dark ? null : styles.shadow)]}
    >
      <View style={styles.top}>
        <View ref={avatar} collapsable={false}><Monogram initials={leadRowInitials(lead.name)} size={46} tone="soft" /></View>
        <View style={styles.text}>
          <View style={styles.nameLine}>
            <Text variant="headline" numberOfLines={1} style={styles.shrink}>{lead.name}</Text>
            {urgent ? <Glyph name="flag" size={13} color={colors.badge} /> : null}
          </View>
          {subtitle ? <Text variant="subhead" color="secondaryLabel" numberOfLines={1}>{subtitle}</Text> : null}
        </View>
        <View style={[styles.arrow, { backgroundColor: colors.circleFill }]}>
          <Glyph name="arrowRight" size={14} color={colors.tint} weight="semibold" />
        </View>
      </View>
      <View style={styles.bottom}>
        <View style={[styles.stage, { backgroundColor: `${stage}${dark ? "33" : "1F"}` }]}>
          <View style={[styles.dot, { backgroundColor: stage }]} />
          <Text variant="footnote" weight="600" numberOfLines={1}>{lead.stage}</Text>
        </View>
        <Text
          variant="footnote"
          weight={note.tone === "plain" ? "400" : "600"}
          color={note.tone === "overdue" ? "overdueText" : note.tone === "today" ? "warningText" : "secondaryLabel"}
          numberOfLines={1}
          style={styles.note}
        >
          {note.text}
        </Text>
      </View>
    </PressScale>
  );
});

const styles = StyleSheet.create({
  card: { borderRadius: radius.photoCard, borderCurve: "continuous", padding: 14, gap: 12 },
  shadow: { shadowColor: "#102A34", shadowOpacity: 0.06, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 1 },
  top: { flexDirection: "row", alignItems: "center", gap: 12 },
  text: { flex: 1, minWidth: 0, gap: 1 },
  nameLine: { flexDirection: "row", alignItems: "center", gap: 6 },
  shrink: { flexShrink: 1 },
  arrow: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  bottom: { flexDirection: "row", alignItems: "center", gap: 10 },
  stage: { flexDirection: "row", alignItems: "center", gap: 6, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 5, maxWidth: "60%" },
  dot: { width: 8, height: 8, borderRadius: 4 },
  note: { flex: 1, textAlign: "right" },
});
