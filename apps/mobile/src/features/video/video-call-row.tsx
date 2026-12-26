import type { MobileVideoCall } from "@estateos/shared/mobile";
import { router } from "expo-router";
import { memo } from "react";
import { StyleSheet, View } from "react-native";

import { Glyph } from "@/components/ui/glyph";
import { PressScale } from "@/components/ui/press-scale";
import { Text } from "@/components/ui/text";
import { cardEdge, useColors, useScheme } from "@/theme";
import { radius } from "@/theme/tokens";

import { callWhen, peopleLine } from "./call-model";

/** One video call: a card in the list, or a plain row inside a customer's card (`plain`). */
export const VideoCallRow = memo(function VideoCallRow({ call, now, plain = false }: { call: MobileVideoCall; now: Date; plain?: boolean }) {
  const colors = useColors();
  const dark = useScheme() === "dark";
  const live = call.status === "LIVE";
  const when = callWhen(call, now);
  const people = peopleLine(call);
  const about = plain ? null : call.client?.name;
  const state = call.status === "CANCELLED" ? "Cancelled" : null;
  return (
    <PressScale
      scaleTo={0.98}
      accessibilityRole="button"
      accessibilityLabel={[call.title, when, about, people, state].filter(Boolean).join(", ")}
      onPress={() => router.push({ pathname: "/video-call/[callId]", params: { callId: call.id } })}
      style={plain ? styles.row : [styles.row, styles.card, { backgroundColor: colors.surface }, cardEdge(colors, dark ? null : styles.shadow)]}
    >
      <View style={[styles.icon, { backgroundColor: live ? colors.tint : colors.circleFill }]}><Glyph name={call.kind === "TEAM" ? "people" : "video"} size={18} color={live ? colors.onTint : colors.tint} /></View>
      <View style={styles.text}>
        <Text variant={plain ? "body" : "headline"} weight="600" numberOfLines={1}>{call.title}</Text>
        <Text variant="subhead" color={live ? "successText" : "secondaryLabel"} weight={live ? "600" : undefined} numberOfLines={2}>{when}</Text>
        <Text variant="footnote" color="secondaryLabel" numberOfLines={1}>{[about, people].filter(Boolean).join(" · ")}</Text>
        {state ? <Text variant="footnote" weight="600" color="secondaryLabel">{state}</Text> : null}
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
