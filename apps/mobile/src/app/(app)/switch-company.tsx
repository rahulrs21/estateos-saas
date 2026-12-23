import { router } from "expo-router";
import { ScrollView, StyleSheet } from "react-native";

import { Text } from "@/components/ui/text";
import { useActiveCompany } from "@/features/company/active-company";
import { CompanyPicker } from "@/features/company/company-picker";
import { useColors } from "@/theme";
import { space } from "@/theme/tokens";

/** Picks the company to work in, in a sheet that fits its content. */
export default function SwitchCompanySheet() {
  const { company, me } = useActiveCompany();
  const colors = useColors();
  return (
    <ScrollView style={{ backgroundColor: colors.groupedBackground }} contentContainerStyle={styles.content}>
      <Text variant="title3" accessibilityRole="header">Switch Company</Text>
      <Text variant="subhead" color="secondaryLabel" style={styles.line}>Your leads, inbox and settings follow the company you pick.</Text>
      <CompanyPicker companies={me.companies} activeId={company.id} onSwitched={() => router.back()} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.screen, paddingTop: 22, paddingBottom: 32, gap: 6 },
  line: { marginBottom: 12 },
});
