import { companyRoleLabels, type MobileCompany } from "@estateos/shared/mobile";
import * as Haptics from "expo-haptics";
import { ActivityIndicator, StyleSheet, View } from "react-native";

import { ApiError } from "@/api/client";
import { useSwitchCompany } from "@/api/queries";
import { Glyph } from "@/components/ui/glyph";
import { PressScale } from "@/components/ui/press-scale";
import { Text } from "@/components/ui/text";
import { useColors, useScheme } from "@/theme";
import { radius } from "@/theme/tokens";

/** Lists the person's companies as cards; picking one makes it active on the server. */
export function CompanyPicker({ companies, activeId, onSwitched }: { companies: MobileCompany[]; activeId: string | null; onSwitched?: () => void }) {
  const colors = useColors();
  const dark = useScheme() === "dark";
  const switchCompany = useSwitchCompany();
  const pendingId = switchCompany.isPending ? switchCompany.variables : null;

  return (
    <View style={styles.list}>
      {companies.map(company => {
        const active = company.id === activeId;
        const role = companyRoleLabels[company.role];
        return (
          <PressScale
            key={company.id}
            scaleTo={0.98}
            accessibilityRole="button"
            accessibilityLabel={`${company.name}, ${role}${active ? ", current company" : ""}`}
            accessibilityHint={active ? undefined : "Switches to this company"}
            accessibilityState={{ selected: active, disabled: active || switchCompany.isPending, busy: pendingId === company.id }}
            disabled={active || switchCompany.isPending}
            onPress={() => switchCompany.mutate(company.id, {
              onSuccess: () => {
                Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
                onSwitched?.();
              },
            })}
            style={[styles.row, { backgroundColor: active ? colors.circleFill : colors.surface, borderColor: active ? colors.tint : "transparent" }, dark || active ? null : styles.shadow]}
          >
            <View style={[styles.icon, { backgroundColor: active ? colors.surface : colors.circleFill }]}><Glyph name="building" size={18} color={colors.tint} /></View>
            <View style={styles.text}>
              <Text variant="headline" numberOfLines={1}>{company.name}</Text>
              <Text variant="footnote" color="secondaryLabel">{role}</Text>
            </View>
            {pendingId === company.id ? <ActivityIndicator color={colors.tint} />
              : active ? <View style={[styles.check, { backgroundColor: colors.tint }]}><Glyph name="checkmark" size={12} color={colors.onTint} weight="bold" /></View>
              : null}
          </PressScale>
        );
      })}
      {switchCompany.error ? (
        <Text variant="footnote" color="destructive" accessibilityLiveRegion="polite" style={styles.error}>
          {switchCompany.error instanceof ApiError ? switchCompany.error.message : "The company could not be switched. Try again."}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 10 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: radius.richCard, borderCurve: "continuous", borderWidth: 1.5 },
  shadow: { shadowColor: "#102A34", shadowOpacity: 0.07, shadowRadius: 16, shadowOffset: { width: 0, height: 6 }, elevation: 2 },
  icon: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center" },
  text: { flex: 1, minWidth: 0, gap: 2 },
  check: { width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  error: { marginHorizontal: 4 },
});
