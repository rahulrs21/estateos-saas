import { canonicalUuid } from "@estateos/shared/leads";
import { MEETING_PROVIDER_LABELS } from "@estateos/shared/meetings";
import { customerOf, type MobileMeeting } from "@estateos/shared/mobile";
import { router } from "expo-router";
import { memo } from "react";
import { StyleSheet, View } from "react-native";

import { Glyph } from "@/components/ui/glyph";
import { PressScale } from "@/components/ui/press-scale";
import { Text } from "@/components/ui/text";
import { cardEdge, useColors, useScheme } from "@/theme";
import { radius } from "@/theme/tokens";

import { meetingState, meetingTime, providerSymbol } from "./meeting-model";

export const openMeeting = (meetingId: string) => router.push({ pathname: "/meeting/[meetingId]", params: { meetingId: canonicalUuid(meetingId) } });

/** One meeting: a card in the list, or a plain row inside a customer's Meetings card (`plain`). */
export const MeetingRow = memo(function MeetingRow({ meeting, now, plain = false }: { meeting: MobileMeeting; now: Date; plain?: boolean }) {
  const colors = useColors();
  const dark = useScheme() === "dark";
  const state = meetingState(meeting, now);
  const time = meetingTime(meeting.startsAt, meeting.endsAt, now);
  const meta = [plain ? null : customerOf(meeting), MEETING_PROVIDER_LABELS[meeting.provider]].filter(Boolean).join(" · ");
  const waiting = meeting.status === "SCHEDULED" && state !== null;
  return (
    <PressScale
      scaleTo={0.98}
      accessibilityRole="button"
      accessibilityLabel={[meeting.title, time, meta, state].filter(Boolean).join(", ")}
      onPress={() => openMeeting(meeting.id)}
      style={plain ? styles.row : [styles.row, styles.card, { backgroundColor: colors.surface }, cardEdge(colors, dark ? null : styles.shadow)]}
    >
      <View style={[styles.icon, { backgroundColor: colors.circleFill }]}><Glyph name={providerSymbol(meeting.provider)} size={18} color={colors.tint} /></View>
      <View style={styles.text}>
        <Text variant={plain ? "body" : "headline"} weight="600" numberOfLines={1}>{meeting.title}</Text>
        <Text variant="subhead" color="secondaryLabel" numberOfLines={2}>{time}</Text>
        <Text variant="footnote" color="secondaryLabel" numberOfLines={1}>{meta}</Text>
        {state ? <Text variant="footnote" weight="600" color={waiting || meeting.status === "NO_SHOW" ? "overdueText" : "secondaryLabel"}>{state}</Text> : null}
      </View>
      <Glyph name="chevronRight" size={12} color={colors.chevron} weight="semibold" />
    </PressScale>
  );
});

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 44 },
  card: { padding: 14, borderRadius: radius.richCard, borderCurve: "continuous" },
  shadow: { shadowColor: "#102A34", shadowOpacity: 0.07, shadowRadius: 16, shadowOffset: { width: 0, height: 6 }, elevation: 2 },
  icon: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center" },
  text: { flex: 1, minWidth: 0, gap: 1 },
});
