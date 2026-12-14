import { companyRoleLabels } from "@estateos/shared/mobile";
import { spacing } from "@estateos/shared/tokens";
import Constants from "expo-constants";
import { router } from "expo-router";
import { useState } from "react";
import { Alert, ScrollView, StyleSheet, Switch, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useSession } from "@/auth/session";
import { Avatar } from "@/design/avatar";
import { Badge } from "@/design/badge";
import { ListRow, ListSection } from "@/design/list";
import { Aurora } from "@/design/gradient";
import { Text } from "@/design/text";
import { useTheme } from "@/design/theme";
import { useActiveCompany } from "@/features/company/active-company";
import { useAppLock } from "@/features/lock/app-lock";
import { SegmentedControl } from "@/components/motion/segmented-control";
import { readAppearance, saveAppearance, type AppearanceMode } from "@/features/appearance/appearance";
import { usePush } from "@/features/push/push-provider";
import { appConfig, variantLabels } from "@/lib/app-config";

export default function AccountScreen() {
  const insets = useSafeAreaInsets();
  const { colors, materials } = useTheme();
  const { signOut } = useSession();
  const lock = useAppLock();
  const [changingLock, setChangingLock] = useState(false);
  const [appearance, setAppearance] = useState<AppearanceMode>(readAppearance);
  const push = usePush();
  const { company, me } = useActiveCompany();
  const config = appConfig();
  const name = me.user.displayName?.trim() || me.user.email;
  const canSwitch = me.companies.length > 1;

  function confirmSignOut() {
    Alert.alert("Sign out of EstateOS?", "You will need your email and password to sign in again on this phone.", [
      { text: "Cancel", style: "cancel" },
      // The phone stops receiving this member's notifications before the session ends.
      { text: "Sign out", style: "destructive", onPress: () => { void push.unregister().finally(() => signOut()); } },
    ]);
  }

  async function changeLock(next: boolean) {
    setChangingLock(true);
    const message = await lock.setEnabled(next);
    setChangingLock(false);
    if (message) Alert.alert("App lock", message);
  }

  return (
    <ScrollView style={{ backgroundColor: materials.canvas }} contentInsetAdjustmentBehavior="never" contentContainerStyle={[styles.content, { paddingTop: insets.top + spacing[4] }]}>
      <Aurora colors={materials.aurora} height={320} />
      <Text variant="largeTitle" accessibilityRole="header" style={styles.title}>Account</Text>

      <View style={styles.profile} accessible accessibilityLabel={`${name}, ${me.user.email}`}>
        <View style={[styles.ring, { borderColor: materials.glassRim }]}>
          <Avatar name={name} size={84} />
        </View>
        <Text variant="title2" weight="800" align="center" numberOfLines={1}>{name}</Text>
        <Text tone="muted" align="center" numberOfLines={1}>{me.user.email}</Text>
      </View>

      <ListSection title="Company" footer={canSwitch ? undefined : "You belong to one company."}>
        <ListRow
          title={company.name}
          icon="building"
          detail={<Badge label={companyRoleLabels[company.role]} tone={company.role === "AGENT" ? "neutral" : "teal"} />}
          onPress={canSwitch ? () => router.push("/switch-company") : undefined}
          accessibilityHint={canSwitch ? "Opens the list of your companies" : undefined}
        />
      </ListSection>

      <ListSection title="Appearance" footer="System follows your phone's light or dark setting.">
        <View style={styles.appearance}>
          <SegmentedControl
            label="Appearance"
            value={appearance}
            onChange={mode => { setAppearance(mode); void saveAppearance(mode); }}
            options={[{ value: "system", label: "System" }, { value: "light", label: "Light" }, { value: "dark", label: "Dark" }]}
          />
        </View>
      </ListSection>

      <ListSection
        title="Security"
        footer={lock.method
          ? `When on, EstateOS asks for ${lock.method} when it opens and after a minute away, and hides its screen in the app switcher.`
          : "Set a screen lock on this phone to use the app lock."}
      >
        <ListRow
          title="App lock"
          icon="lock"
          control={(
            <Switch
              accessibilityLabel="App lock"
              value={lock.enabled}
              disabled={changingLock || (!lock.method && !lock.enabled)}
              onValueChange={next => { void changeLock(next); }}
              trackColor={{ true: colors.primary, false: colors.muted }}
            />
          )}
        />
      </ListSection>

      <ListSection title="This app">
        <ListRow title="Environment" icon="flag" iconTone="violet" detail={variantLabels[config.variant]} />
        <ListRow title="Server" icon="globe" iconTone="blue" detail={new URL(config.apiUrl).host} />
        <ListRow title="Version" icon="update" iconTone="amber" detail={Constants.expoConfig?.version ?? "Unknown"} />
      </ListSection>

      {config.variant === "development" ? (
        <ListSection title="Developer" footer="Checks the phone side of Copilot voice mode. Nothing leaves the phone.">
          <ListRow title="Voice check" icon="sparkles" iconTone="violet" onPress={() => router.push("/voice-check")} />
        </ListSection>
      ) : null}

      <ListSection>
        <ListRow title="Sign out" icon="signOut" tone="destructive" chevron={false} onPress={confirmSignOut} />
      </ListSection>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  appearance: { padding: spacing[3] },
  content: { paddingHorizontal: spacing[4], paddingBottom: spacing[10], gap: spacing[6] },
  title: { paddingHorizontal: spacing[1] },
  profile: { alignItems: "center", gap: spacing[1] },
  ring: { borderRadius: 999, borderWidth: 3, padding: 2, marginBottom: spacing[2] },
});
