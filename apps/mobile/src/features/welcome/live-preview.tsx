import { spacing } from "@estateos/shared/tokens";
import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { cancelAnimation, Easing, FadeInUp, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";

import { Icon, type IconName } from "@/design/icon";
import { PulseDot } from "@/design/motion";
import { Text } from "@/design/text";

/*
 * A live-looking preview of EstateOS at work, as on the website's showcase: a WhatsApp lead, a
 * viewing and a won deal arrive one after another, then the stack floats gently. Sample data,
 * decorative: hidden from screen readers.
 */

const SAMPLES: { icon: IconName; tint: string; kicker: string; title: string; detail: string }[] = [
  { icon: "chat", tint: "#25d366", kicker: "New lead · WhatsApp", title: "Layla Al Mansoori", detail: "2BR in Dubai Marina · AED 2.4M" },
  { icon: "calendar", tint: "#60a5fa", kicker: "Viewing booked", title: "Thu, 6:30 PM", detail: "Marina Gate 2, unit 3104" },
  { icon: "checkCircle", tint: "#fbbf24", kicker: "Deal · Won", title: "AED 2,400,000", detail: "Assigned to Omar · Commission ready" },
];

export function LivePreview() {
  const reduceMotion = useReducedMotion();
  const float = useSharedValue(0);
  useEffect(() => {
    if (reduceMotion) return;
    float.set(withRepeat(withTiming(1, { duration: 3200, easing: Easing.inOut(Easing.sin) }), -1, true));
    return () => cancelAnimation(float);
  }, [reduceMotion, float]);
  const floating = useAnimatedStyle(() => ({ transform: [{ translateY: -6 * float.get() }] }));

  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.wrap}>
      <Animated.View style={[styles.stack, floating]}>
        {SAMPLES.map((sample, index) => (
          <Animated.View
            key={sample.kicker}
            entering={reduceMotion ? undefined : FadeInUp.delay(450 + index * 380).springify().damping(16)}
            style={[styles.card, { marginLeft: index * 14, marginRight: (SAMPLES.length - 1 - index) * 14 }]}
          >
            <View style={[styles.icon, { backgroundColor: `${sample.tint}26` }]}>
              <Icon name={sample.icon} size={18} color={sample.tint} />
            </View>
            <View style={styles.text}>
              <View style={styles.kickerRow}>
                {index === 0 ? <PulseDot color={sample.tint} size={7} /> : null}
                <Text variant="caption" weight="700" style={styles.kicker} numberOfLines={1}>{sample.kicker}</Text>
              </View>
              <Text weight="800" style={styles.title} numberOfLines={1} maxFontSizeMultiplier={1.4}>{sample.title}</Text>
              <Text variant="caption" style={styles.detail} numberOfLines={1} maxFontSizeMultiplier={1.4}>{sample.detail}</Text>
            </View>
          </Animated.View>
        ))}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: spacing[6] },
  stack: { gap: spacing[2] },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing[3],
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[3],
    borderRadius: 20,
    borderCurve: "continuous",
    backgroundColor: "rgba(255,255,255,0.1)",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.22)",
    shadowColor: "#000000",
    shadowOpacity: 0.25,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
  },
  icon: { width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  text: { flex: 1, minWidth: 0 },
  kickerRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  kicker: { color: "rgba(255,255,255,0.85)" },
  title: { color: "#ffffff" },
  detail: { color: "rgba(255,255,255,0.85)" },
});
