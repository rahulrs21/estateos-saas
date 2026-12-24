import { useCallback, useEffect, useState } from "react";
import { Modal, StyleSheet, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import Animated, { interpolate, useAnimatedStyle, useReducedMotion } from "react-native-reanimated";

import { registerDialog, type Answer, type Question } from "@/lib/ask";
import { useLargeText } from "@/lib/text-scale";
import { useColors, useGlassPane } from "@/theme";
import { controlRim } from "@/theme/tokens";

import { useShown } from "./glass-popup";
import { PressScale } from "./press-scale";
import { SlideToConfirm } from "./slide-to-confirm";
import { Text } from "./text";

/** How long "Deleted" stays before the dialog leaves. */
const DONE_MS = 700;

/** Shows what lib/ask asks while Liquid Glass is on. Once, at the app's root. */
export function DialogHost() {
  const [state, setState] = useState<{ id: number; question: Question; closing: boolean } | null>(null);
  useEffect(() => registerDialog(question => setState(current => ({ id: (current?.id ?? 0) + 1, question, closing: false }))), []);
  const close = useCallback(() => setState(current => (current ? { ...current, closing: true } : null)), []);
  // An answer may ask the next question at once, so only the dialog that is closing is taken away.
  const gone = useCallback(() => setState(current => (current?.closing ? null : current)), []);
  return state ? <GlassDialog key={state.id} question={state.question} closing={state.closing} onClose={close} onGone={gone} /> : null;
}

/**
 * Liquid Glass's Dialog, laid out as Apple lays out an alert: the title, a line, then the answers in
 * one row, the way out first; more than two, or a slide, are stacked with the way out last. A tap
 * outside does not answer it; Back is the way out.
 */
function GlassDialog({ question, closing, onClose, onGone }: { question: Question; closing: boolean; onClose: () => void; onGone: () => void }) {
  const pane = useGlassPane();
  const reduceMotion = useReducedMotion();
  const shown = useShown(closing, onGone);
  // While a slide's work runs there is no way out: it cannot be taken back.
  const [working, setWorking] = useState(false);
  const { title, message, answers } = question;
  const large = useLargeText();
  const stacked = large || answers.length > 2 || answers.some(answer => answer.slide);
  const wayOut = answers.find(answer => answer.style === "cancel") ?? (answers.length === 1 ? answers[0] : undefined);
  const answered = (answer: Answer | undefined) => {
    if (closing || working) return;
    onClose();
    answer?.onPress?.();
  };
  const dim = useAnimatedStyle(() => ({ opacity: Math.min(1, shown.get()) }));
  const body = useAnimatedStyle(() => ({
    opacity: Math.min(1, shown.get() * 1.4),
    transform: [{ scale: reduceMotion ? 1 : interpolate(shown.get(), [0, 1], [0.92, 1]) }],
  }));

  return (
    <Modal visible transparent animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={() => { if (wayOut) answered(wayOut); }}>
      {/* A modal is a window of its own: gestures (the slide) need their root in it too. */}
      <GestureHandlerRootView style={styles.fill} pointerEvents={closing ? "none" : "auto"}>
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: pane?.dialogDim }, dim]} />
        <View style={styles.center}>
          <Animated.View accessibilityViewIsModal accessibilityRole="alert" style={[styles.pane, { backgroundColor: pane?.face, outlineColor: pane?.edge }, body]}>
            <View style={styles.words}>
              <Text variant="headline" accessibilityRole="header">{title}</Text>
              {message ? <Text variant="subhead" color="secondaryLabel">{message}</Text> : null}
            </View>
            <View style={stacked ? styles.stack : styles.row}>
              {(stacked ? [...answers].reverse() : answers).map(answer => (answer.slide ? (
                <SlideToConfirm
                  key={answer.text}
                  {...answer.slide}
                  onWorking={setWorking}
                  onDone={() => { setTimeout(onClose, DONE_MS); }}
                />
              ) : (
                <AnswerButton key={answer.text} answer={answer} disabled={working} grow={!stacked} onPress={() => answered(answer)} />
              )))}
            </View>
          </Animated.View>
        </View>
      </GestureHandlerRootView>
    </Modal>
  );
}

function AnswerButton({ answer, grow, disabled, onPress }: { answer: Answer; grow: boolean; disabled: boolean; onPress: () => void }) {
  const colors = useColors();
  const solid = Boolean(answer.main);
  return (
    <PressScale
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      swellTo={1.03}
      hitSlop={0}
      onPress={onPress}
      style={[styles.answer, grow ? styles.grow : null, { backgroundColor: solid ? colors.tint : colors.fill }, solid ? controlRim : null, disabled ? styles.disabled : null]}
    >
      <Text variant="headline" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ color: solid ? colors.onTint : answer.style === "destructive" ? colors.destructive : colors.label }}>{answer.text}</Text>
    </PressScale>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
  pane: { width: "100%", maxWidth: 340, borderRadius: 34, borderCurve: "continuous", padding: 14, gap: 18, outlineWidth: 1, outlineOffset: -1 },
  words: { gap: 6, paddingHorizontal: 8, paddingTop: 10 },
  row: { flexDirection: "row", gap: 8 },
  stack: { gap: 8 },
  answer: { minHeight: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", paddingHorizontal: 12 },
  grow: { flex: 1 },
  disabled: { opacity: 0.45 },
});
