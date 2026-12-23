import type { MobileLeadSummary } from "@estateos/shared/mobile";
import { router } from "expo-router";
import { memo, useMemo, useRef } from "react";
import { Linking, StyleSheet, View } from "react-native";
import ReanimatedSwipeable, { type SwipeableMethods } from "react-native-gesture-handler/ReanimatedSwipeable";
import Animated, { interpolate, useAnimatedStyle, type SharedValue } from "react-native-reanimated";

import { Glyph, type SymbolName } from "@/components/ui/glyph";
import type { QuickAction } from "@/components/ui/quick-look";
import { PressScale } from "@/components/ui/press-scale";
import { Text } from "@/components/ui/text";
import { placeCall } from "@/features/calls/place-call";
import { askAbout } from "@/features/copilot/ask-subject";
import { callUrl, whatsAppUrl } from "@/lib/contact";
import { useColors } from "@/theme";

import { LeadCard } from "./lead-card";

type Action = { name: string; label: string; symbol: SymbolName; run: () => void };

/** What a lead card's swipes offer: call and WhatsApp to the right (when there is a number), stage and follow-up to the left. */
export function leadSwipeActions(lead: MobileLeadSummary): { contact: Action[]; work: Action[] } {
  const call = callUrl(lead.phone);
  const whatsApp = whatsAppUrl(lead.phone);
  const open = (url: string) => () => { void Linking.openURL(url).catch(() => undefined); };
  const contact: Action[] = [
    ...(call ? [{ name: "call", label: `Call ${lead.name}`, symbol: "phone" as const, run: () => placeCall({ subject: lead.archived ? null : { kind: "LEAD", id: lead.id }, name: lead.name, phone: lead.phone }) }] : []),
    ...(whatsApp ? [{ name: "whatsapp", label: `WhatsApp ${lead.name}`, symbol: "bubble" as const, run: open(whatsApp) }] : []),
  ];
  const work: Action[] = lead.archived ? [] : [
    { name: "stage", label: "Change stage", symbol: "flag", run: () => router.push({ pathname: "/lead-stage", params: { leadId: lead.id } }) },
    { name: "followUp", label: "Schedule follow-up", symbol: "calendar", run: () => router.push({ pathname: "/lead-follow-up", params: { leadId: lead.id } }) },
  ];
  return { contact, work };
}

/** Quick Look on a lead (a long press): open it, the swipe actions, and add a note. */
export function leadQuickActions(lead: MobileLeadSummary, open: (leadId: string) => void): QuickAction[] {
  const { contact, work } = leadSwipeActions(lead);
  const titles: Record<string, string> = { call: "Call", whatsapp: "WhatsApp", stage: "Change Stage", followUp: "Schedule Follow-up" };
  return [
    { label: "Open Lead", symbol: "arrowRight", onPress: () => open(lead.id) },
    ...[...contact, ...work].map(action => ({ label: titles[action.name] ?? action.label, symbol: action.symbol, onPress: action.run })),
    ...(lead.archived ? [] : [{ label: "Add Note", symbol: "compose" as const, onPress: () => router.push({ pathname: "/lead-note", params: { leadId: lead.id } }) }]),
    { label: "Ask AI", symbol: "sparkles", onPress: () => askAbout("lead", lead.name) },
  ];
}

/** A round action that grows into view as the card is swiped. */
function SwipeAction({ action, progress, onDone }: { action: Action; progress: SharedValue<number>; onDone: () => void }) {
  const colors = useColors();
  const shown = useAnimatedStyle(() => ({ opacity: interpolate(progress.get(), [0, 0.6, 1], [0, 0.4, 1], "clamp"), transform: [{ scale: interpolate(progress.get(), [0, 1], [0.6, 1], "clamp") }] }));
  return (
    <Animated.View style={shown}>
      <PressScale
        accessibilityRole="button"
        accessibilityLabel={action.label}
        onPress={() => { onDone(); action.run(); }}
        style={styles.action}
      >
        <View style={[styles.circle, { backgroundColor: colors.tint }]}><Glyph name={action.symbol} size={20} color={colors.onTint} /></View>
        <Text variant="caption2" color="secondaryLabel" numberOfLines={1}>{action.name === "followUp" ? "Follow-up" : action.name === "whatsapp" ? "WhatsApp" : action.name.charAt(0).toUpperCase() + action.name.slice(1)}</Text>
      </PressScale>
    </Animated.View>
  );
}

/**
 * A lead card that swipes, as mail apps do: right for call and WhatsApp, left for stage and
 * follow-up. A tap still opens the lead; the actions close the card once used.
 */
export const SwipeableLeadCard = memo(function SwipeableLeadCard({ lead, now, onPress, onLongPress }: {
  lead: MobileLeadSummary; now: Date; onPress: (leadId: string) => void; onLongPress?: (lead: MobileLeadSummary) => void;
}) {
  const swipeable = useRef<SwipeableMethods>(null);
  const { contact, work } = useMemo(() => leadSwipeActions(lead), [lead]);
  const close = () => swipeable.current?.close();
  const actions = useMemo(() => [...contact, ...work].map(({ name, label, run }) => ({ name, label, run })), [contact, work]);
  return (
    <ReanimatedSwipeable
      ref={swipeable}
      friction={1.6}
      leftThreshold={48}
      rightThreshold={48}
      overshootLeft={false}
      overshootRight={false}
      containerStyle={styles.container}
      renderLeftActions={contact.length ? progress => <View style={styles.actions}>{contact.map(action => <SwipeAction key={action.name} action={action} progress={progress} onDone={close} />)}</View> : undefined}
      renderRightActions={work.length ? progress => <View style={styles.actions}>{work.map(action => <SwipeAction key={action.name} action={action} progress={progress} onDone={close} />)}</View> : undefined}
    >
      <LeadCard lead={lead} now={now} onPress={onPress} onLongPress={onLongPress} actions={actions} />
    </ReanimatedSwipeable>
  );
});

const styles = StyleSheet.create({
  container: { overflow: "visible" },
  actions: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 10 },
  action: { alignItems: "center", gap: 4, width: 62 },
  circle: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center" },
});
