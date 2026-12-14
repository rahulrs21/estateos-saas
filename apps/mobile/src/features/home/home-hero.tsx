import { companyRoleLabels } from "@estateos/shared/mobile";
import { spacing } from "@estateos/shared/tokens";
import { router, useIsFocused } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import Animated, { FadeInDown, useReducedMotion } from "react-native-reanimated";

import { Avatar } from "@/design/avatar";
import { Gradient } from "@/design/gradient";
import { Icon } from "@/design/icon";
import { FloatingOrbs, PressScale } from "@/design/motion";
import { Text } from "@/design/text";
import { useActiveCompany } from "@/features/company/active-company";
import { dubaiDayLabel, firstName, greeting } from "@/lib/greeting";

/** The brand band's colours: the website hero's deep teal, in light and dark mode alike. */
export const HERO_BAND = ["#032e27", "#05574a", "#0a7a64"] as const;
const GLOW = ["#2dd4bf", "#38bdf8", "#a7f3d0"] as const;

/**
 * The top of Home: a deep brand band with drifting light (as behind the website's hero), the
 * date, a greeting that rises in, notifications, the account and the company switcher. The
 * Today card overlaps its lower edge, so `overlap` leaves room for it.
 */
export function HomeHero({ topInset, unread, overlap }: { topInset: number; unread: number; overlap: number }) {
  const { width } = useWindowDimensions();
  const focused = useIsFocused();
  const reduceMotion = useReducedMotion();
  const { company, me } = useActiveCompany();
  const name = firstName(me.user.displayName);
  const canSwitch = me.companies.length > 1;
  const rise = (order: number) => (reduceMotion ? undefined : FadeInDown.delay(order * 90).springify().damping(17));

  return (
    <View style={[styles.band, { paddingTop: topInset + spacing[3], paddingBottom: overlap + spacing[5] }]}>
      {focused ? <StatusBar style="light" /> : null}
      <Gradient colors={HERO_BAND} start={{ x: 0, y: 0 }} end={{ x: 0.8, y: 1 }} style={StyleSheet.absoluteFill} />
      <FloatingOrbs colors={GLOW} width={width} />

      <View style={styles.row}>
        <Animated.View entering={rise(0)} style={styles.headerText}>
          <Text variant="footnote" weight="700" style={styles.date}>{dubaiDayLabel()}</Text>
          <Text variant="largeTitle" accessibilityRole="header" style={styles.greeting}>{name ? `${greeting()},\n${name}` : greeting()}</Text>
        </Animated.View>
        <Animated.View entering={rise(1)} style={styles.actions}>
          <PressScale
            accessibilityRole="button"
            accessibilityLabel={unread ? `Notifications, ${unread} unread` : "Notifications"}
            hitSlop={8}
            onPress={() => router.push("/notifications")}
            style={styles.bell}
          >
            <Icon name="bell" size={20} color="#ffffff" />
            {unread ? (
              <View style={styles.badge}>
                <Text variant="caption" weight="800" style={styles.badgeText} maxFontSizeMultiplier={1.2}>{unread > 99 ? "99+" : unread}</Text>
              </View>
            ) : null}
          </PressScale>
          <PressScale accessibilityRole="button" accessibilityLabel="Account" hitSlop={8} onPress={() => router.navigate("/account")} style={styles.avatarRing}>
            <Avatar name={me.user.displayName?.trim() || me.user.email} size={42} />
          </PressScale>
        </Animated.View>
      </View>

      <Animated.View entering={rise(2)} style={styles.pillWrap}>
        <PressScale
          accessibilityRole={canSwitch ? "button" : undefined}
          accessibilityLabel={`${company.name}, ${companyRoleLabels[company.role]}`}
          accessibilityHint={canSwitch ? "Switches company" : undefined}
          disabled={!canSwitch}
          haptic={canSwitch}
          onPress={() => router.push("/switch-company")}
          style={styles.pill}
        >
          <Icon name="building" size={15} color="#b9f7df" />
          <Text variant="footnote" weight="800" numberOfLines={1} style={styles.white}>{company.name}</Text>
          <Text variant="footnote" style={styles.role}>· {companyRoleLabels[company.role]}</Text>
          {canSwitch ? <Icon name="chevronDown" size={13} color="#ffffff" /> : null}
        </PressScale>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  band: { overflow: "hidden", borderBottomLeftRadius: 34, borderBottomRightRadius: 34, borderCurve: "continuous", paddingHorizontal: spacing[5], gap: spacing[4] },
  row: { flexDirection: "row", alignItems: "flex-start", gap: spacing[3] },
  headerText: { flex: 1, gap: spacing[1] },
  date: { color: "rgba(255,255,255,0.82)", textTransform: "uppercase", letterSpacing: 0.8 },
  greeting: { color: "#ffffff" },
  white: { color: "#ffffff" },
  role: { color: "rgba(255,255,255,0.82)" },
  actions: { flexDirection: "row", alignItems: "center", gap: spacing[2] },
  bell: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.14)", borderWidth: StyleSheet.hairlineWidth, borderColor: "rgba(255,255,255,0.25)" },
  badge: { position: "absolute", top: -3, right: -3, minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 4, alignItems: "center", justifyContent: "center", backgroundColor: "#ef4444", borderWidth: 2, borderColor: HERO_BAND[1] },
  badgeText: { color: "#ffffff", fontSize: 10, lineHeight: 13 },
  avatarRing: { borderRadius: 26, padding: 2, borderWidth: 2, borderColor: "rgba(255,255,255,0.5)" },
  pillWrap: { alignSelf: "flex-start" },
  pill: { flexDirection: "row", alignItems: "center", gap: spacing[2], paddingHorizontal: spacing[3] + 2, paddingVertical: spacing[2], borderRadius: 999, backgroundColor: "rgba(255,255,255,0.12)", borderWidth: StyleSheet.hairlineWidth, borderColor: "rgba(255,255,255,0.25)" },
});
