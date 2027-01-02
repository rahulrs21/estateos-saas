import { companyRoleLabels, managesTeam, seesApprovals, seesCampaigns } from "@estateos/shared/mobile";
import Constants from "expo-constants";
import { router } from "expo-router";
import { useState } from "react";
import { Linking, Platform, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { usePendingApprovalCount } from "@/api/approvals";
import { useTaskCount } from "@/api/queries";
import { useSession } from "@/auth/session";
import { HeroButton } from "@/components/ui/hero-header";
import { HeroSurface } from "@/components/ui/hero-surface";
import { StatusStrip, useStripScroll } from "@/components/ui/status-strip";
import { useLightStatusBar } from "@/lib/status-bar";
import { PressScale } from "@/components/ui/press-scale";
import { CardRow, ChoicePills, FormCard, SwitchRow } from "@/components/ui/rich-form";
import { Text } from "@/components/ui/text";
import { readAppearance, saveAppearance, type AppearanceChoice } from "@/features/appearance/appearance";
import { useActiveCompany } from "@/features/company/active-company";
import { leadRowInitials } from "@/features/leads/leads-model";
import { useAppLock } from "@/features/lock/app-lock";
import { usePush } from "@/features/push/push-provider";
import { ask } from "@/lib/ask";
import { appConfig, variantLabels } from "@/lib/app-config";
import { groundStyle, useColors, useScheme } from "@/theme";
import { useGlassHeldOff } from "@/theme/glass";
import { radius, space } from "@/theme/tokens";

// On iPhone Account is a page sheet below the status bar; on Android it covers the screen.
const IOS = Platform.OS === "ios";
const APPEARANCE = [{ value: "system", label: "System" }, { value: "light", label: "Light" }, { value: "dark", label: "Dark" }] as const;

/**
 * 11 Account in the rich look: the green top with the member's avatar, name, email and role; then
 * cards for the company, shortcuts, preferences (appearance, app lock, notifications), this app,
 * and Sign Out. Only what the phone can do is listed; the rest stays on the web.
 */
export default function AccountScreen() {
  const colors = useColors();
  const dark = useScheme() === "dark";
  const insets = useSafeAreaInsets();
  useLightStatusBar();
  const { scrolled, onScroll } = useStripScroll();
  const { signOut } = useSession();
  const { company, me } = useActiveCompany();
  const lock = useAppLock();
  const push = usePush();
  const tasks = useTaskCount(company.id).data;
  const decides = seesApprovals(company.role);
  const approvals = usePendingApprovalCount(company.id, decides);
  const [appearance, setAppearance] = useState<AppearanceChoice>(readAppearance);
  const glassHeldOff = useGlassHeldOff();
  const changeAppearance = (change: Partial<AppearanceChoice>) => {
    const next = { ...appearance, ...change };
    setAppearance(next);
    void saveAppearance(next);
  };
  const [changingLock, setChangingLock] = useState(false);
  const config = appConfig();
  const name = me.user.displayName?.trim() || me.user.email;
  const canSwitch = me.companies.length > 1;

  const confirmSignOut = () => {
    ask("Sign out of EstateOS?", "You will need your email and password to sign in again on this phone.", [
      { text: "Cancel", style: "cancel" },
      // The phone stops receiving this member's notifications before the session ends.
      { text: "Sign Out", main: true, onPress: () => { void push.unregister().finally(() => signOut()); } },
    ]);
  };

  const changeLock = async (next: boolean) => {
    setChangingLock(true);
    const message = await lock.setEnabled(next);
    setChangingLock(false);
    if (message) ask("App Lock", message);
  };

  // Notifications: ask when not decided; when refused, only the phone's Settings can change it.
  const pushRow = push.permission === "granted"
    ? { value: "On", onPress: undefined }
    : push.permission === "unavailable"
      ? { value: "Not available", onPress: undefined }
      : push.permission === "denied"
        ? { value: "Off", onPress: () => { void Linking.openSettings(); }, hint: "Opens this app's settings on the phone" }
        : { value: "Off", onPress: () => { void push.enable(); }, hint: "Asks to allow notifications" };

  return (
    <View style={[styles.fill, { backgroundColor: colors.groupedBackground }]}>
      <ScrollView onScroll={onScroll} scrollEventThrottle={16} contentContainerStyle={styles.page}>
        <HeroSurface style={[styles.hero, { paddingTop: IOS ? 20 : insets.top + 12 }]}>
          <View style={styles.heroBar}>
            <Text variant="largeTitle" accessibilityRole="header" style={{ color: colors.onHero }}>Account</Text>
            <HeroButton symbol="close" label="Done" onPress={() => router.back()} />
          </View>
          <View style={styles.profile} accessible accessibilityLabel={`${name}, ${me.user.email}, ${companyRoleLabels[company.role]} at ${company.name}`}>
            <View style={styles.avatar}>
              <Text allowFontScaling={false} style={[styles.initials, { color: colors.heroEnd }]}>{leadRowInitials(name) || "?"}</Text>
            </View>
            <View style={styles.profileText}>
              <Text variant="title2" weight="700" numberOfLines={1} style={{ color: colors.onHero }}>{name}</Text>
              {name !== me.user.email ? <Text variant="subhead" numberOfLines={1} style={{ color: colors.onHeroMuted }}>{me.user.email}</Text> : null}
              <View style={styles.roleChip}><Text variant="footnote" weight="600" style={{ color: colors.onHero }}>{`${companyRoleLabels[company.role]} · ${company.name}`}</Text></View>
            </View>
          </View>
        </HeroSurface>

        <View style={[styles.sheet, groundStyle(colors), { paddingBottom: insets.bottom + 32 }]}>
          <FormCard symbol="building" title="Company" footer={canSwitch ? undefined : "You belong to one company."}>
            <CardRow
              title={company.name}
              value={companyRoleLabels[company.role]}
              onPress={canSwitch ? () => router.push("/switch-company") : undefined}
              accessibilityHint={canSwitch ? "Opens the list of your companies" : undefined}
            />
          </FormCard>

          <FormCard symbol="sparkles" title="Shortcuts">
            <CardRow symbol="contacts" title="Contacts" onPress={() => router.push("/contacts")} />
            <CardRow symbol="phone" title="Calls" onPress={() => router.push("/calls")} />
            <CardRow symbol="calendarFill" title="Meetings" onPress={() => router.push("/meetings")} />
            <CardRow symbol="video" title="Video Calls" onPress={() => router.push("/video-calls")} />
            <CardRow symbol="trophy" title="Deals" onPress={() => router.push("/deals")} />
            <CardRow symbol="building" title="Projects and developers" onPress={() => router.push("/projects")} />
            <CardRow symbol="calendar" title="Tasks and agenda" value={tasks == null ? null : tasks ? `${tasks} open` : "None open"} onPress={() => router.push("/agenda")} />
            {decides ? <CardRow symbol="shield" title="Approvals" value={approvals == null ? null : approvals ? `${approvals} waiting` : "None waiting"} onPress={() => router.push("/approvals")} /> : null}
            <CardRow symbol="compose" title="AI Content" onPress={() => router.push("/ai-content")} />
            <CardRow symbol="chart" title="Reports" onPress={() => router.push("/reports")} />
            {seesCampaigns(company.role) ? <CardRow symbol="flag" title="Marketing" onPress={() => router.push("/marketing")} /> : null}
            {managesTeam(company.role) ? <CardRow symbol="people" title="Team" onPress={() => router.push("/team")} /> : null}
            <CardRow symbol="bell" title="Notifications" onPress={() => router.push("/notifications")} />
          </FormCard>

          <FormCard
            symbol="shield"
            title="Preferences"
            footer={lock.method
              ? `App lock asks for ${lock.method} when EstateOS opens and after a minute away, and hides its screen in the app switcher.`
              : "Set a screen lock on this phone to use the app lock."}
          >
            <ChoicePills
              label="Appearance"
              options={APPEARANCE}
              value={appearance.mode}
              onChange={mode => changeAppearance({ mode })}
            />
            <View style={styles.setting}>
              <SwitchRow
                symbol="drop"
                title="Liquid Glass"
                value={appearance.glass && !glassHeldOff}
                disabled={glassHeldOff}
                onValueChange={glass => changeAppearance({ glass })}
              />
              <Text variant="footnote" color="secondaryLabel">
                {glassHeldOff
                  ? `Off while ${IOS ? "Reduce Transparency" : "High contrast text"} is on in this phone's accessibility settings.`
                  : "See-through cards and glass buttons over soft colour, in light and dark mode."}
              </Text>
            </View>
            <CardRow symbol="bellOutline" title="Phone notifications" value={pushRow.value} onPress={pushRow.onPress} accessibilityHint={pushRow.hint} />
            <SwitchRow
              symbol="shield"
              title="App lock"
              value={lock.enabled}
              disabled={changingLock || (!lock.method && !lock.enabled)}
              onValueChange={next => { void changeLock(next); }}
            />
          </FormCard>

          <FormCard symbol="doc" title="This app">
            <CardRow title="Environment" value={variantLabels[config.variant]} />
            <CardRow title="Server" value={new URL(config.apiUrl).host} />
            <CardRow title="Version" value={Constants.expoConfig?.version ?? "Unknown"} />
            {config.variant === "development" ? (
              <>
                <CardRow symbol="mic" title="Voice check" onPress={() => router.push("/voice-check")} />
                <CardRow symbol="sparkles" title="Component gallery" onPress={() => router.push("/gallery")} />
              </>
            ) : null}
          </FormCard>

          <PressScale
            scaleTo={0.98}
            accessibilityRole="button"
            accessibilityLabel="Sign Out"
            onPress={confirmSignOut}
            style={[styles.signOut, { backgroundColor: colors.surface, borderColor: colors.destructive }, dark || colors.glassEdge ? null : styles.shadow]}
          >
            <Text variant="headline" color="destructive">Sign Out</Text>
          </PressScale>
          <Text variant="footnote" color="secondaryLabel" style={styles.footer}>
            Websites, landing pages, automations and finance are on the EstateOS web app.
          </Text>
        </View>
      </ScrollView>
      {IOS ? null : <StatusStrip scrolled={scrolled} />}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  hero: { paddingHorizontal: 20, paddingBottom: 48, gap: 18 },
  heroBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  profile: { flexDirection: "row", alignItems: "center", gap: 16 },
  avatar: { width: 76, height: 76, borderRadius: 38, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center" },
  initials: { fontSize: 28, lineHeight: 34, fontWeight: "700" },
  profileText: { flex: 1, minWidth: 0, gap: 2, alignItems: "flex-start" },
  roleChip: { marginTop: 6, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 4, backgroundColor: "rgba(255,255,255,0.18)" },
  // The sheet reaches the end of the page, so its ground (Liquid Glass) never stops short.
  page: { flexGrow: 1 },
  sheet: { flexGrow: 1, marginTop: -28, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, borderCurve: "continuous", paddingHorizontal: space.screen, paddingTop: 22, gap: 14 },
  setting: { gap: 4 },
  signOut: { minHeight: 52, borderRadius: radius.photoCard, borderCurve: "continuous", borderWidth: 1.5, alignItems: "center", justifyContent: "center" },
  shadow: { shadowColor: "#0A2C25", shadowOpacity: 0.06, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 1 },
  footer: { marginHorizontal: 8, textAlign: "center" },
});
