import { spacing } from "@estateos/shared/tokens";
import { router } from "expo-router";
import { ScrollView } from "react-native";

import { useActiveCompany } from "@/features/company/active-company";
import { CompanyPicker } from "@/features/company/company-picker";

export default function SwitchCompanySheet() {
  const { company, me } = useActiveCompany();
  return (
    <ScrollView contentContainerStyle={{ padding: spacing[4], paddingBottom: spacing[8] }}>
      <CompanyPicker companies={me.companies} activeId={company.id} onSwitched={() => router.back()} />
    </ScrollView>
  );
}
