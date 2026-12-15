import type { VoiceState } from "@estateos/shared/ai";
import type { CopilotCard } from "@estateos/shared/mobile";
import { minTouchTarget, radius, spacing } from "@estateos/shared/tokens";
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

import { Aurora, Gradient } from "@/design/gradient";
import { Icon } from "@/design/icon";
import { Text } from "@/design/text";
import { useTheme } from "@/design/theme";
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
  const { colors, materials, tiles } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <Modal visible animationType="fade" presentationStyle="fullScreen" statusBarTranslucent onRequestClose={onEnd}>
      <View style={[styles.fill, { backgroundColor: materials.canvas }]}>
        <Aurora colors={materials.aurora} height={460} />
        <View style={[styles.header, { paddingTop: insets.top + spacing[2] }]}>
          <Text variant="headline" weight="700">Copilot voice</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="End voice mode"
            hitSlop={12}
            onPress={onEnd}
            style={({ pressed }) => [styles.round, { backgroundColor: materials.glassStrong, borderColor: materials.glassBorder }, pressed ? styles.pressed : null]}
          >
            <Icon name="close" size={20} color={colors.foreground} />
          </Pressable>
        </View>

        <View style={styles.center}>
          <Orb state={state} getLevel={getLevel} onPress={onOrbPress} />
          <Text variant="title3" weight="800" align="center" accessibilityRole="header">{muted && state === "listening" ? "Muted" : LABELS[state]}</Text>
          <Text variant="title3" align="center" numberOfLines={5} accessibilityLiveRegion="polite" style={styles.caption}>
            {caption || " "}
          </Text>
          <Text variant="footnote" tone="muted" align="center">{hint(state, caption)}</Text>
          {notice ? (
            <View accessible accessibilityRole="alert" style={[styles.notice, { backgroundColor: tiles.rose.bg }]}>
              <Icon name="warning" size={16} color={tiles.rose.fg} />
              <Text variant="footnote" style={[styles.flex, { color: tiles.rose.fg }]}>{notice}</Text>
            </View>
          ) : null}
        </View>

        {cards.length ? <View style={styles.cards}><RecordCards cards={cards} /></View> : null}

        <View style={[styles.controls, { paddingBottom: insets.bottom + spacing[4] }]}>
          <Pressable
            accessibilityRole="togglebutton"
            accessibilityLabel={muted ? "Unmute the microphone" : "Mute the microphone"}
            accessibilityState={{ checked: muted, disabled: state === "idle" }}
            disabled={state === "idle"}
            onPress={onToggleMute}
            style={({ pressed }) => [
              styles.control,
              { backgroundColor: muted ? colors.foreground : materials.glassStrong, borderColor: materials.glassBorder },
              state === "idle" ? styles.disabled : null,
              pressed ? styles.pressed : null,
            ]}
          >
            <Icon name={muted ? "micOff" : "mic"} size={24} color={muted ? colors.background : colors.foreground} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="End voice mode"
            onPress={onEnd}
            style={({ pressed }) => [styles.control, styles.end, { backgroundColor: colors.destructive }, pressed ? styles.pressed : null]}
          >
            <Icon name="close" size={26} color="#ffffff" />
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

/** The orb grows with the voice it hears or speaks, and breathes while thinking (still with Reduce Motion). */
function Orb({ state, getLevel, onPress }: { state: VoiceState; getLevel: () => number; onPress: () => void }) {
  const { materials } = useTheme();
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
  const [first, second] = materials.brand;

  return (
    <Pressable accessibilityRole="button" accessibilityLabel={ORB_LABELS[state]} onPress={onPress} style={styles.orbArea}>
      <Animated.View style={[styles.halo, { backgroundColor: first }, haloStyle]} />
      <Animated.View style={[styles.orb, orbStyle]}>
        <Gradient colors={[first, second]} start={{ x: 0.2, y: 0 }} end={{ x: 0.8, y: 1 }} style={styles.orbFill}>
          <Icon name={state === "idle" ? "mic" : "sparkles"} size={44} color={materials.brandText} />
        </Gradient>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  flex: { flex: 1 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: spacing[5] },
  round: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", borderWidth: StyleSheet.hairlineWidth },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: spacing[3], paddingHorizontal: spacing[6] },
  caption: { minHeight: 64 },
  notice: { flexDirection: "row", alignItems: "center", gap: spacing[2], borderRadius: radius.lg, paddingHorizontal: spacing[3], paddingVertical: spacing[2], marginTop: spacing[2] },
  cards: { paddingBottom: spacing[2] },
  controls: { flexDirection: "row", justifyContent: "center", alignItems: "center", gap: spacing[8], paddingTop: spacing[3] },
  control: { width: minTouchTarget + 16, height: minTouchTarget + 16, borderRadius: (minTouchTarget + 16) / 2, alignItems: "center", justifyContent: "center", borderWidth: StyleSheet.hairlineWidth },
  end: { borderWidth: 0 },
  orbArea: { width: ORB * 1.6, height: ORB * 1.6, alignItems: "center", justifyContent: "center", marginBottom: spacing[4] },
  halo: { position: "absolute", width: ORB, height: ORB, borderRadius: ORB / 2 },
  orb: { width: ORB, height: ORB, borderRadius: ORB / 2, overflow: "hidden" },
  orbFill: { flex: 1, alignItems: "center", justifyContent: "center" },
  disabled: { opacity: 0.4 },
  pressed: { opacity: 0.7 },
});
