import { LinearGradient } from "expo-linear-gradient";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Glyph } from "@/components/ui/glyph";
import { HeroButton } from "@/components/ui/hero-header";
import { useLightStatusBar } from "@/lib/status-bar";
import { PressScale } from "@/components/ui/press-scale";
import { Text } from "@/components/ui/text";
import { useColors } from "@/theme";
import { size } from "@/theme/tokens";

/**
 * Chat's header in the rich look: the deep green gradient with a round back button carrying the
 * inbox's unread count, the person's white avatar, name and channel (tap for their lead, or the
 * conversation's details), and a round call button. The thread's sheet slides up over its bottom.
 */
export function ChatHeader({ title, subtitle, initials, unread, onBack, onOpenPerson, personHint, onCall }: {
  title: string;
  /** Under the name: "WhatsApp". */
  subtitle: string | null;
  initials: string | null;
  unread: number;
  onBack: () => void;
  onOpenPerson: () => void;
  personHint: string;
  onCall: (() => void) | null;
}) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  useLightStatusBar();
  return (
    <LinearGradient colors={[colors.heroStart, colors.heroEnd]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.hero, { paddingTop: insets.top + 6 }]}>
      <View>
        <HeroButton symbol="back" label={unread > 0 ? `Inbox, ${unread} unread` : "Inbox"} onPress={onBack} />
        {unread > 0 ? (
          <View style={[styles.badge, { borderColor: colors.heroStart }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <Text variant="caption2" weight="700" allowFontScaling={false} style={{ color: colors.heroEnd }}>{unread > 99 ? "99+" : unread}</Text>
          </View>
        ) : null}
      </View>
      <PressScale accessibilityRole="button" accessibilityLabel={title} accessibilityHint={personHint} onPress={onOpenPerson} style={styles.person}>
        <View style={styles.avatar} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {initials
            ? <Text allowFontScaling={false} style={[styles.initials, { color: colors.heroEnd }]}>{initials.slice(0, 2).toUpperCase()}</Text>
            : <Glyph name="person" size={22} color={colors.heroEnd} />}
        </View>
        <View style={styles.name}>
          <View style={styles.titleRow}>
            <Text variant="headline" numberOfLines={1} style={[styles.shrink, { color: colors.onHero }]}>{title}</Text>
            <Glyph name="chevronRight" size={11} color={colors.onHeroMuted} weight="semibold" />
          </View>
          {subtitle ? <Text variant="footnote" numberOfLines={1} style={{ color: colors.onHeroMuted }}>{subtitle}</Text> : null}
        </View>
      </PressScale>
      {onCall ? <HeroButton symbol="phone" label={`Call ${title}`} onPress={onCall} /> : <View style={styles.spacer} />}
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  hero: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16, paddingBottom: 36 },
  badge: { position: "absolute", top: -4, right: -6, minWidth: 20, height: 20, borderRadius: 10, borderWidth: 2, paddingHorizontal: 4, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center" },
  person: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 10 },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center" },
  initials: { fontSize: 17, lineHeight: 21, fontWeight: "700" },
  name: { flex: 1, minWidth: 0 },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  shrink: { flexShrink: 1 },
  spacer: { width: size.touch },
});
