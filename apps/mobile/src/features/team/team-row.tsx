import { formatLeadDate } from "@estateos/shared/leads";
import { companyRoleLabels, INVITATION_DELIVERY_LABELS, INVITATION_STATE_LABELS, memberLine, type MobileInvitation, type MobileTeamMember } from "@estateos/shared/mobile";
import { ActivityIndicator, StyleSheet, View } from "react-native";

import { Monogram } from "@/components/ui/avatar";
import { Glyph } from "@/components/ui/glyph";
import { PressScale } from "@/components/ui/press-scale";
import { Text } from "@/components/ui/text";
import { leadRowInitials } from "@/features/leads/leads-model";
import { cardEdge, useColors, useScheme } from "@/theme";
import { radius } from "@/theme/tokens";

/** One person. With `onPress` the row opens what the member may do with them. */
function TeamRow({ initials, title, lines, saving, onPress }: { initials: string | null; title: string; lines: (string | null)[]; saving: boolean; onPress?: () => void }) {
  const colors = useColors();
  const dark = useScheme() === "dark";
  const shown = lines.filter(line => line !== null);
  const label = [title, ...shown].join(", ");
  const look = [styles.card, { backgroundColor: colors.surface }, cardEdge(colors, dark ? null : styles.shadow)];
  const content = (
    <>
      <Monogram initials={initials} size={46} tone="soft" />
      <View style={styles.text}>
        <Text variant="headline" numberOfLines={2}>{title}</Text>
        {shown.map(line => <Text key={line} variant="subhead" color="secondaryLabel" numberOfLines={2}>{line}</Text>)}
      </View>
      {saving ? <ActivityIndicator color={colors.tint} /> : onPress ? (
        <View style={[styles.more, { backgroundColor: colors.circleFill }]}><Glyph name="more" size={16} color={colors.tint} /></View>
      ) : null}
    </>
  );
  if (!onPress) return <View accessible accessibilityLabel={label} style={look}>{content}</View>;
  return (
    <PressScale scaleTo={0.98} accessibilityRole="button" accessibilityLabel={label} accessibilityHint="Shows what you can change" accessibilityState={{ busy: saving }} disabled={saving} onPress={onPress} style={look}>
      {content}
    </PressScale>
  );
}

export function MemberRow({ member, saving, onPress }: { member: MobileTeamMember; saving: boolean; onPress: (member: MobileTeamMember) => void }) {
  const name = member.name ?? member.email;
  return (
    <TeamRow
      initials={leadRowInitials(name)}
      title={member.isYou ? `${name} (You)` : name}
      lines={[member.name ? member.email : null, memberLine(member)]}
      saving={saving}
      onPress={member.canManage ? () => onPress(member) : undefined}
    />
  );
}

export function InvitationRow({ invitation, saving, onPress }: { invitation: MobileInvitation; saving: boolean; onPress: (invitation: MobileInvitation) => void }) {
  const waiting = invitation.state === "PENDING";
  return (
    <TeamRow
      initials={null}
      title={invitation.email}
      lines={[
        `${companyRoleLabels[invitation.role]} · ${INVITATION_STATE_LABELS[invitation.state]}`,
        waiting ? INVITATION_DELIVERY_LABELS[invitation.delivery] : null,
        waiting ? `Until ${formatLeadDate(invitation.expiresAt)}` : null,
      ]}
      saving={saving}
      onPress={invitation.canRenew || invitation.canReinvite ? () => onPress(invitation) : undefined}
    />
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: radius.richCard, borderCurve: "continuous" },
  shadow: { shadowColor: "#102A34", shadowOpacity: 0.07, shadowRadius: 16, shadowOffset: { width: 0, height: 6 }, elevation: 2 },
  text: { flex: 1, minWidth: 0, gap: 1 },
  more: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center" },
});
