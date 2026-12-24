import { canonicalUuid, formatDubaiTime } from "@estateos/shared/leads";
import type { MobileCallRow } from "@estateos/shared/mobile";
import { router } from "expo-router";
import { memo } from "react";
import { StyleSheet, View } from "react-native";

import { Glyph } from "@/components/ui/glyph";
import { PressScale } from "@/components/ui/press-scale";
import { Text } from "@/components/ui/text";
import { cardEdge, useColors, useScheme } from "@/theme";
import { radius } from "@/theme/tokens";

import { callCustomer, callDirection, callLength, callTitle, missedCall } from "./call-model";

export const openCall = (callId: string) => router.push({ pathname: "/call/[callId]", params: { callId: canonicalUuid(callId) } });

/** One call in the list: who it was with (or, on one customer's list, how it went), then how, when and by whom. */
export const CallRowCard = memo(function CallRowCard({ call, oneCustomer = false }: { call: MobileCallRow; oneCustomer?: boolean }) {
  const colors = useColors();
  const dark = useScheme() === "dark";
  const missed = missedCall(call);
  const title = oneCustomer ? callTitle(call) : callCustomer(call);
  const lines = [
    oneCustomer ? null : callTitle(call),
    [callDirection(call), callLength(call.durationSeconds), formatDubaiTime(call.startedAt), call.agent].filter(Boolean).join(" · "),
  ].filter(Boolean) as string[];
  const followUp = call.followUpRequired && !call.followUp;
  return (
    <PressScale
      scaleTo={0.98}
      accessibilityRole="button"
      accessibilityLabel={[title, ...lines, call.notes, followUp ? "follow-up needed" : null].filter(Boolean).join(", ")}
      onPress={() => openCall(call.id)}
      style={[styles.card, { backgroundColor: colors.surface }, cardEdge(colors, dark ? null : styles.shadow)]}
    >
      <View style={[styles.icon, { backgroundColor: colors.circleFill }]}>
        <Glyph name="phone" size={18} color={missed ? colors.overdueText : colors.tint} />
      </View>
      <View style={styles.text}>
        <Text variant="headline" numberOfLines={1}>{title}</Text>
        {lines.map((line, index) => <Text key={index} variant={index === lines.length - 1 ? "footnote" : "subhead"} color="secondaryLabel" numberOfLines={2}>{line}</Text>)}
        {call.notes ? <Text variant="subhead" numberOfLines={2}>{call.notes}</Text> : null}
        {followUp ? <Text variant="footnote" weight="600" color="overdueText">Follow-up needed</Text> : null}
      </View>
      <Glyph name="chevronRight" size={12} color={colors.chevron} weight="semibold" />
    </PressScale>
  );
});

const styles = StyleSheet.create({
  card: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: radius.richCard, borderCurve: "continuous" },
  shadow: { shadowColor: "#102A34", shadowOpacity: 0.07, shadowRadius: 16, shadowOffset: { width: 0, height: 6 }, elevation: 2 },
  icon: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center" },
  text: { flex: 1, minWidth: 0, gap: 2 },
});
