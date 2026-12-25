import type { VoiceState } from "@estateos/shared/ai";
import type { CopilotCard } from "@estateos/shared/mobile";
import { useEffect } from "react";
import { Modal, Pressable, StyleSheet, View } from "react-native";
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { LinearGradient } from "expo-linear-gradient";

import { AuroraBackground } from "@/components/ui/backgrounds/aurora-background";
import { Glyph } from "@/components/ui/glyph";
import { Text } from "@/components/ui/text";
import { useLightStatusBarWhileShown } from "@/lib/status-bar";
import { useColors } from "@/theme";
import { RecordCards } from "@/features/copilot/ask-ai-items";
import { EASE_IN_OUT } from "@/lib/motion";

const ORB = 168;

const LABELS: Record<VoiceState, string> = {
  idle: "Voice mode is off",
  listening: "Listening",
  thinking: "Thinking",
  speaking: "Speaking",
};

const ORB_LABELS: Record<VoiceState, string> = {
  idle: "Start voice mode",
  listening: "Finish the question",
  thinking: "Stop the answer",
  speaking: "Interrupt the answer",
};

function hint(state: VoiceState, caption: string) {
  if (state === "idle") return "Tap the orb to start again.";
  if (state === "listening") return caption ? "Tap the orb when you have finished." : "Ask about your leads, follow-ups, listings or projects.";
  if (state === "thinking") return "Tap the orb to stop.";
  return "Tap the orb or start talking to interrupt.";
}

export interface VoiceOverlayProps {
  state: VoiceState;
  caption: string;
  notice: string | null;
  cards: CopilotCard[];
  muted: boolean;
  getLevel: () => number;
  onOrbPress: () => void;
  onToggleMute: () => void;
  onEnd: () => void;
}

/**
 * Copilot voice mode, full screen: an orb that follows the microphone while listening and the
 * answer while speaking, what was heard or is being said, any record cards, and mute and end.
 */
export function VoiceOverlay({ state, caption, notice, cards, muted, getLevel, onOrbPress, onToggleMute, onEnd }: VoiceOverlayProps) {
  const colors = useColors();
  useLightStatusBarWhileShown();
  const insets = useSafeAreaInsets();

  return (
    <Modal visible animationType="fade" presentationStyle="fullScreen" statusBarTranslucent onRequestClose={onEnd}>
      <LinearGradient colors={[colors.heroStart, colors.heroEnd]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.fill}>
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.aurora]}><AuroraBackground stars={false} /></View>
        <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
          <Text variant="headline" style={{ color: colors.onHero }}>Copilot Voice</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="End voice mode"
            hitSlop={12}
            onPress={onEnd}
            style={({ pressed }) => [styles.round, pressed ? styles.pressed : null]}
          >
            <Glyph name="close" size={18} color={colors.onHero} weight="semibold" />
          </Pressable>
        </View>

        <View style={styles.center}>
          <Orb state={state} getLevel={getLevel} onPress={onOrbPress} />
          <Text variant="title3" weight="700" accessibilityRole="header" style={[styles.middle, { color: colors.onHero }]}>{muted && state === "listening" ? "Muted" : LABELS[state]}</Text>
          <Text variant="title3" weight="400" numberOfLines={5} accessibilityLiveRegion="polite" style={[styles.middle, styles.caption, { color: colors.onHero }]}>
            {caption || " "}
          </Text>
          <Text variant="footnote" style={[styles.middle, { color: colors.onHeroMuted }]}>{hint(state, caption)}</Text>
          {notice ? (
            <View accessible accessibilityRole="alert" style={styles.notice}>
              <Glyph name="warning" size={16} color="#FFFFFF" />
              <Text variant="footnote" style={[styles.flex, { color: "#FFFFFF" }]}>{notice}</Text>
            </View>
          ) : null}
        </View>

        {cards.length ? <View style={styles.cards}><RecordCards cards={cards} /></View> : null}

        <View style={[styles.controls, { paddingBottom: insets.bottom + 16 }]}>
          <Pressable
            accessibilityRole="togglebutton"
            accessibilityLabel={muted ? "Unmute the microphone" : "Mute the microphone"}
            accessibilityState={{ checked: muted, disabled: state === "idle" }}
            disabled={state === "idle"}
            onPress={onToggleMute}
            style={({ pressed }) => [
              styles.control,
              { backgroundColor: muted ? "#FFFFFF" : "rgba(255,255,255,0.16)" },
              state === "idle" ? styles.disabled : null,
              pressed ? styles.pressed : null,
            ]}
          >
            <Glyph name={muted ? "micOff" : "mic"} size={24} color={muted ? colors.heroEnd : colors.onHero} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="End voice mode"
            onPress={onEnd}
            style={({ pressed }) => [styles.control, { backgroundColor: colors.destructive }, pressed ? styles.pressed : null]}
          >
            <Glyph name="close" size={24} color="#FFFFFF" weight="bold" />
          </Pressable>
        </View>
      </LinearGradient>
    </Modal>
  );
}

/** The orb grows with the voice it hears or speaks, and breathes while thinking (still with Reduce Motion). */
function Orb({ state, getLevel, onPress }: { state: VoiceState; getLevel: () => number; onPress: () => void }) {
  const colors = useColors();
  const reduceMotion = useReducedMotion();
  const scale = useSharedValue(1);
  const halo = useSharedValue(0.25);

  useEffect(() => {
    cancelAnimation(scale);
    cancelAnimation(halo);
    if (reduceMotion) { scale.set(1); halo.set(state === "idle" ? 0.15 : 0.35); return; }
    if (state === "thinking") {
      scale.set(withRepeat(withSequence(withTiming(1.06, { duration: 700, easing: EASE_IN_OUT }), withTiming(0.96, { duration: 700, easing: EASE_IN_OUT })), -1, true));
      halo.set(withTiming(0.3, { duration: 300 }));
      return;
    }
    if (state === "idle") { scale.set(withTiming(0.92, { duration: 250 })); halo.set(withTiming(0.12, { duration: 250 })); return; }
    // Listening or speaking: follow the sound level about 16 times a second.
    const timer = setInterval(() => {
      const level = Math.min(1, Math.max(0, getLevel()));
      scale.set(withTiming(1 + level * 0.32, { duration: 90 }));
      halo.set(withTiming(0.22 + level * 0.5, { duration: 120 }));
    }, 60);
    return () => clearInterval(timer);
  }, [state, reduceMotion, getLevel, scale, halo]);

  const orbStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  const haloStyle = useAnimatedStyle(() => ({ opacity: halo.get(), transform: [{ scale: 1.18 + (scale.get() - 1) * 1.6 }] }));

  return (
    <Pressable accessibilityRole="button" accessibilityLabel={ORB_LABELS[state]} onPress={onPress} style={styles.orbArea}>
      <Animated.View style={[styles.halo, { backgroundColor: colors.tint }, haloStyle]} />
      <Animated.View style={[styles.orb, orbStyle]}>
        <LinearGradient colors={["#FFFFFF", "#CFF3E8"]} start={{ x: 0.2, y: 0 }} end={{ x: 0.8, y: 1 }} style={styles.orbFill}>
          <Glyph name={state === "idle" ? "mic" : "sparkles"} size={44} color={colors.heroEnd} />
        </LinearGradient>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  flex: { flex: 1 },
  aurora: { opacity: 0.5 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 20 },
  round: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.16)" },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12, paddingHorizontal: 28 },
  middle: { textAlign: "center" },
  caption: { minHeight: 64 },
  notice: { flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10, marginTop: 8, backgroundColor: "rgba(255,59,48,0.35)" },
  cards: { paddingBottom: 8 },
  controls: { flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 40, paddingTop: 12 },
  control: { width: 64, height: 64, borderRadius: 32, alignItems: "center", justifyContent: "center" },
  orbArea: { width: ORB * 1.6, height: ORB * 1.6, alignItems: "center", justifyContent: "center", marginBottom: 16 },
  halo: { position: "absolute", width: ORB, height: ORB, borderRadius: ORB / 2 },
  orb: { width: ORB, height: ORB, borderRadius: ORB / 2, overflow: "hidden" },
  orbFill: { flex: 1, alignItems: "center", justifyContent: "center" },
  disabled: { opacity: 0.4 },
  pressed: { opacity: 0.7 },
});
