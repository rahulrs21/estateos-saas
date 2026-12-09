import { leadStatusLabels, leadStatusOptions } from "@estateos/shared/leads";
import { leadStatusDots, radius, spacing, typography } from "@estateos/shared/tokens";
import Constants from "expo-constants";
import { ScrollView, StyleSheet, Text, View } from "react-native";

import { type Theme, useTheme } from "@/design/theme";
import { appConfig, variantLabels } from "@/lib/app-config";

/**
 * Foundation build: shows which server and environment this install talks to, and renders the
 * pipeline straight from the web's shared definitions. Sign-in and the workspace come next.
 */
export default function FoundationScreen() {
  const theme = useTheme();
  const styles = createStyles(theme);
  const config = appConfig();
  const server = new URL(config.apiUrl).host;

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content}>
      <Text style={styles.sectionLabel} accessibilityRole="header">This build</Text>
      <View style={styles.card}>
        <Row styles={styles} label="Environment" value={variantLabels[config.variant]} />
        <Row styles={styles} label="Server" value={server} />
        <Row styles={styles} label="Version" value={Constants.expoConfig?.version ?? "Unknown"} last />
      </View>

      <Text style={styles.sectionLabel} accessibilityRole="header">Pipeline stages</Text>
      <View style={styles.card}>
        {leadStatusOptions.map((status, index) => (
          <View key={status} style={[styles.row, index === leadStatusOptions.length - 1 && styles.rowLast]}>
            <View style={[styles.dot, { backgroundColor: leadStatusDots[status] }]} accessibilityElementsHidden importantForAccessibility="no" />
            <Text style={styles.rowValue}>{leadStatusLabels[status]}</Text>
          </View>
        ))}
      </View>

      <Text style={styles.footnote}>Sign-in, leads, inbox and tasks arrive in the next builds.</Text>
    </ScrollView>
  );
}

function Row({ styles, label, value, last = false }: { styles: Styles; label: string; value: string; last?: boolean }) {
  return (
    <View style={[styles.row, last && styles.rowLast]} accessible accessibilityLabel={`${label}: ${value}`}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue} numberOfLines={1}>{value}</Text>
    </View>
  );
}

type Styles = ReturnType<typeof createStyles>;

function createStyles({ colors }: Theme) {
  return StyleSheet.create({
    content: { padding: spacing[4], paddingBottom: spacing[10], gap: spacing[2] },
    sectionLabel: { ...typography.footnote, color: colors.mutedForeground, fontWeight: "600", marginTop: spacing[4], marginHorizontal: spacing[1] },
    card: { backgroundColor: colors.card, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, overflow: "hidden" },
    row: {
      minHeight: 48, flexDirection: "row", alignItems: "center", gap: spacing[3], paddingHorizontal: spacing[4], paddingVertical: spacing[3],
      borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border,
    },
    rowLast: { borderBottomWidth: 0 },
    rowLabel: { ...typography.body, color: colors.mutedForeground, flex: 1 },
    rowValue: { ...typography.body, color: colors.foreground, flexShrink: 1 },
    dot: { width: 8, height: 8, borderRadius: radius.full },
    footnote: { ...typography.footnote, color: colors.mutedForeground, marginTop: spacing[4], marginHorizontal: spacing[1] },
  });
}
