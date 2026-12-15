import { spacing } from "@estateos/shared/tokens";
import { StyleSheet, View } from "react-native";
import Animated, { FadeInUp, useReducedMotion } from "react-native-reanimated";

import { Icon, type IconName } from "@/design/icon";
import { DURATION, EASE_OUT } from "@/lib/motion";
import { Text } from "@/design/text";

/*
 * A live-looking preview of EstateOS at work, as on the website's showcase: a WhatsApp lead, a
 * viewing and a won deal arrive one after another (250 ms ease-out, 250 ms apart). Sample data,
 * decorative: hidden from screen readers.
 */

const SAMPLES: { icon: IconName; tint: string; kicker: string; title: string; detail: string }[] = [
  { icon: "chat", tint: "#25d366", kicker: "New lead · WhatsApp", title: "Layla Al Mansoori", detail: "2BR in Dubai Marina · AED 2.4M" },
  { icon: "calendar", tint: "#60a5fa", kicker: "Viewing booked", title: "Thu, 6:30 PM", detail: "Marina Gate 2, unit 3104" },
  { icon: "checkCircle", tint: "#fbbf24", kicker: "Deal · Won", title: "AED 2,400,000", detail: "Assigned to Omar · Commission ready" },
];

/** Built once: each sample arrives 250 ms after the one before. */
const ARRIVE = [0, 1, 2].map(index => FadeInUp.duration(DURATION.enter).easing(EASE_OUT).delay(300 + index * 250));

export function LivePreview() {
  const reduceMotion = useReducedMotion();

  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.wrap}>
      <View style={styles.stack}>
        {SAMPLES.map((sample, index) => (
          <Animated.View
            key={sample.kicker}
            entering={reduceMotion ? undefined : ARRIVE[index]}
            style={[styles.card, { marginLeft: index * 14, marginRight: (SAMPLES.length - 1 - index) * 14 }]}
          >
            <View style={[styles.icon, { backgroundColor: `${sample.tint}26` }]}>
              <Icon name={sample.icon} size={18} color={sample.tint} />
            </View>
            <View style={styles.text}>
              <View style={styles.kickerRow}>
                {index === 0 ? <View style={[styles.dot, { backgroundColor: sample.tint }]} /> : null}
                <Text variant="caption" weight="700" style={styles.kicker} numberOfLines={1}>{sample.kicker}</Text>
              </View>
              <Text weight="800" style={styles.title} numberOfLines={1} maxFontSizeMultiplier={1.4}>{sample.title}</Text>
              <Text variant="caption" style={styles.detail} numberOfLines={1} maxFontSizeMultiplier={1.4}>{sample.detail}</Text>
            </View>
          </Animated.View>
        ))}
      </View>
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
  dot: { width: 7, height: 7, borderRadius: 4 },
  kickerRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  kicker: { color: "rgba(255,255,255,0.85)" },
  title: { color: "#ffffff" },
  detail: { color: "rgba(255,255,255,0.85)" },
});
