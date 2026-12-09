import { companyRoleLabels, type MobileCompany } from "@estateos/shared/mobile";
import * as Haptics from "expo-haptics";
import { ActivityIndicator, View } from "react-native";

import { ApiError } from "@/api/client";
import { useSwitchCompany } from "@/api/queries";
import { Badge } from "@/design/badge";
import { Icon } from "@/design/icon";
import { ListRow, ListSection } from "@/design/list";
import { Text } from "@/design/text";
import { useTheme } from "@/design/theme";

/** Lists the person's companies; picking one makes it active on the server. */
export function CompanyPicker({ companies, activeId, onSwitched }: { companies: MobileCompany[]; activeId: string | null; onSwitched?: () => void }) {
  const { colors } = useTheme();
  const switchCompany = useSwitchCompany();
  const pendingId = switchCompany.isPending ? switchCompany.variables : null;

  return (
    <View style={{ gap: 12 }}>
      <ListSection>
        {companies.map(company => {
          const active = company.id === activeId;
          return (
            <ListRow
              key={company.id}
              title={company.name}
              icon="building"
              chevron={false}
              accessibilityHint={active ? "Current company" : "Switches to this company"}
              detail={
                <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                  <Badge label={companyRoleLabels[company.role]} tone={company.role === "AGENT" ? "neutral" : "teal"} />
                  {pendingId === company.id ? <ActivityIndicator color={colors.primary} /> : active ? <Icon name="check" color={colors.primary} /> : null}
                </View>
              }
              onPress={active || switchCompany.isPending ? undefined : () => switchCompany.mutate(company.id, {
                onSuccess: () => {
                  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
                  onSwitched?.();
                },
              })}
            />
          );
        })}
      </ListSection>
      {switchCompany.error ? (
        <Text variant="footnote" tone="destructive" accessibilityLiveRegion="polite" style={{ marginHorizontal: 16 }}>
          {switchCompany.error instanceof ApiError ? switchCompany.error.message : "The company could not be switched. Try again."}
        </Text>
      ) : null}
    </View>
  );
}
