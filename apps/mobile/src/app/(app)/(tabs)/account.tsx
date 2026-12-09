import { companyRoleLabels } from "@estateos/shared/mobile";
import { spacing } from "@estateos/shared/tokens";
import Constants from "expo-constants";
import { router } from "expo-router";
import { Alert, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useSession } from "@/auth/session";
import { Avatar } from "@/design/avatar";
import { Badge } from "@/design/badge";
import { ListRow, ListSection } from "@/design/list";
import { Text } from "@/design/text";
import { useActiveCompany } from "@/features/company/active-company";
import { appConfig, variantLabels } from "@/lib/app-config";

export default function AccountScreen() {
  const insets = useSafeAreaInsets();
  const { signOut } = useSession();
  const { company, me } = useActiveCompany();
  const config = appConfig();
  const name = me.user.displayName?.trim() || me.user.email;
  const canSwitch = me.companies.length > 1;

  function confirmSignOut() {
    Alert.alert("Sign out of EstateOS?", "You will need your email and password to sign in again on this phone.", [
      { text: "Cancel", style: "cancel" },
      { text: "Sign out", style: "destructive", onPress: () => { void signOut(); } },
    ]);
  }

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={[styles.content, { paddingTop: insets.top + spacing[4] }]}>
      <Text variant="title1" accessibilityRole="header" style={styles.title}>Account</Text>

      <View style={styles.profile} accessible accessibilityLabel={`${name}, ${me.user.email}`}>
        <Avatar name={name} size={56} />
        <View style={styles.profileText}>
          <Text variant="title3" numberOfLines={1}>{name}</Text>
          <Text tone="muted" numberOfLines={1}>{me.user.email}</Text>
        </View>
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

      <ListSection title="This app">
        <ListRow title="Environment" detail={variantLabels[config.variant]} />
        <ListRow title="Server" detail={new URL(config.apiUrl).host} />
        <ListRow title="Version" detail={Constants.expoConfig?.version ?? "Unknown"} />
      </ListSection>

      <ListSection>
        <ListRow title="Sign out" icon="signOut" tone="destructive" chevron={false} onPress={confirmSignOut} />
      </ListSection>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: spacing[4], paddingBottom: spacing[10], gap: spacing[6] },
  title: { paddingHorizontal: spacing[1] },
  profile: { flexDirection: "row", alignItems: "center", gap: spacing[4], paddingHorizontal: spacing[1] },
  profileText: { flex: 1, gap: 2 },
});
