import type { RingingVideoCall } from "@estateos/shared/mobile";
import { useEffect, useState } from "react";
import { AppState, StyleSheet, Vibration, View } from "react-native";
import Animated, { FadeInUp, FadeOutUp, useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useRingingVideoCalls, useVideoCallAction } from "@/api/video-calls";
import { Monogram } from "@/components/ui/avatar";
import { TintedButton, PrimaryButton } from "@/components/ui/buttons";
import { Glyph } from "@/components/ui/glyph";
import { PressScale } from "@/components/ui/press-scale";
import { Text } from "@/components/ui/text";
import { leadRowInitials } from "@/features/leads/leads-model";
import { DURATION, EASE_OUT } from "@/lib/motion";
import { useSolidColors } from "@/theme";
import { radius } from "@/theme/tokens";

import { canJoinVideo } from "./native";

/** Wait, buzz, pause, buzz, long pause: like a phone ringing. */
const RING = [0, 500, 250, 500, 1750];
const ringKey = (call: RingingVideoCall) => `${call.id}:${call.ringUntil}`;

/**
 * A colleague is calling. The phone vibrates until it is answered, declined or over (a minute). It
 * makes no sound of its own: Android would play it even on silent. With the app closed, the push rings
 * the way the phone's notifications do.
 */
export function IncomingCall({ companyId, activeId, joiningId, join }: { companyId: string; activeId: string | null; joiningId: string | null; join: (callId: string, media: { video: boolean }) => Promise<boolean> }) {
  const { data } = useRingingVideoCalls(companyId);
  const [dismissed, setDismissed] = useState<readonly string[]>([]);
  const call = data?.find(item => item.id !== activeId && !dismissed.includes(ringKey(item)));
  if (!call) return null;
  const key = ringKey(call);
  const dismiss = () => setDismissed(list => [...list, key]);
  return <Ringing key={key} call={call} companyId={companyId} inCall={activeId !== null} busy={joiningId !== null} onAnswer={video => { void join(call.id, { video }).then(joined => { if (joined) dismiss(); }); }} onDone={dismiss} />;
}

function Ringing({ call, companyId, inCall, busy, onAnswer, onDone }: { call: RingingVideoCall; companyId: string; inCall: boolean; busy: boolean; onAnswer: (video: boolean) => void; onDone: () => void }) {
  const colors = useSolidColors();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const action = useVideoCallAction(companyId, call.id);
  const able = canJoinVideo();

  useEffect(() => {
    // Only while the app is on screen: Android would go on vibrating behind other apps. ("unknown" at launch counts as in front.)
    const buzz = () => Vibration.vibrate(RING, true);
    if (AppState.currentState !== "background" && AppState.currentState !== "inactive") buzz();
    const app = AppState.addEventListener("change", next => { if (next === "active") buzz(); else Vibration.cancel(); });
    return () => { app.remove(); Vibration.cancel(); };
  }, []);
  useEffect(() => {
    const over = setTimeout(onDone, Math.max(0, Date.parse(call.ringUntil) - Date.now()));
    return () => clearTimeout(over);
  });

  const decline = () => { onDone(); action.mutate({ type: "decline" }); };
  const about = call.kind === "TEAM" ? call.title : call.client ? `Client call with ${call.client}` : call.title;
  return (
    <Animated.View
      entering={reduceMotion ? undefined : FadeInUp.duration(DURATION.enter).easing(EASE_OUT)}
      exiting={reduceMotion ? undefined : FadeOutUp.duration(DURATION.exit).easing(EASE_OUT)}
      style={[styles.host, { top: insets.top + 8 }]}
      pointerEvents="box-none"
    >
      <View accessibilityRole="alert" accessibilityLiveRegion="assertive" style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.separator }]}>
        <View style={styles.who}>
          <Monogram initials={leadRowInitials(call.from) || null} size={48} tone="soft" />
          <View style={styles.text}>
            <Text variant="headline" numberOfLines={1}>{`${call.from} is calling`}</Text>
            <Text variant="subhead" color="secondaryLabel" numberOfLines={1}>{about}</Text>
          </View>
          <PressScale accessibilityRole="button" accessibilityLabel="Decline" disabled={busy} onPress={decline} style={[styles.decline, { backgroundColor: colors.destructive }]}>
            <Glyph name="hangUp" size={22} color="#FFFFFF" />
          </PressScale>
        </View>
        {inCall ? <Text variant="footnote" color="secondaryLabel">Answering leaves the call you are in.</Text> : null}
        {able ? (
          <View style={styles.buttons}>
            <PrimaryButton title="Answer" size="inline" grow busyLabel="Joining" loading={busy} accessibilityHint="Joins with your camera on" onPress={() => onAnswer(true)} />
            <TintedButton title="Audio Only" size="inline" disabled={busy} onPress={() => onAnswer(false)} />
          </View>
        ) : <Text variant="footnote" color="secondaryLabel">Install the newest EstateOS to answer on this phone, or answer on the website.</Text>}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  host: { position: "absolute", left: 12, right: 12, zIndex: 900, elevation: 900, alignItems: "center" },
  card: { width: "100%", maxWidth: 480, gap: 12, padding: 14, borderRadius: radius.richCard, borderCurve: "continuous", borderWidth: StyleSheet.hairlineWidth, shadowColor: "#0A2C25", shadowOpacity: 0.22, shadowRadius: 20, shadowOffset: { width: 0, height: 8 }, elevation: 12 },
  who: { flexDirection: "row", alignItems: "center", gap: 12 },
  text: { flex: 1, minWidth: 0, gap: 1 },
  decline: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center" },
  buttons: { flexDirection: "row", gap: 8 },
});
