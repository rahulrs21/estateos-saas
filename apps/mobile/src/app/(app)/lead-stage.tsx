import { canChangeLeadStage, leadStageChoice, type LeadStageOption } from "@estateos/shared/leads";
import { leadStatusDots, minTouchTarget, radius, spacing } from "@estateos/shared/tokens";
import { router, useLocalSearchParams } from "expo-router";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";

import { useLead, useMoveLeadStage } from "@/api/leads";
import { Icon } from "@/design/icon";
import { EmptyState } from "@/design/states";
import { Text } from "@/design/text";
import { useTheme } from "@/design/theme";
import { useActiveCompany } from "@/features/company/active-company";

/** Moves a lead along its pipeline, in a native sheet. Same choices and rules as the web. */
export default function LeadStageSheet() {
  const { leadId = "" } = useLocalSearchParams<{ leadId: string }>();
  const { company } = useActiveCompany();
  const { colors } = useTheme();
  const detail = useLead(company.id, leadId);
  const move = useMoveLeadStage(company.id, leadId);

  if (!detail.data) return <EmptyState icon="leads" title="This lead is unavailable" />;
  const { lead, pipelines } = detail.data;
  const choice = leadStageChoice(lead, pipelines);
  const editable = canChangeLeadStage(choice);

  function choose(option: LeadStageOption) {
    if (!option.selected && editable) move.mutate({ choice, option });
    router.back();
  }

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Text variant="footnote" tone="muted" style={styles.caption}>
        {editable ? `Move ${lead.name} to another stage.` : "This lead's stage can no longer change."}
      </Text>
      <View style={[styles.group, { backgroundColor: colors.card, borderColor: colors.border }]} accessibilityRole="radiogroup">
        {choice.options.map((option, index) => (
          <Pressable
            key={option.id}
            accessibilityRole="radio"
            accessibilityState={{ checked: option.selected, disabled: !editable }}
            accessibilityLabel={option.name}
            disabled={!editable}
            onPress={() => choose(option)}
            style={({ pressed }) => [
              styles.option,
              index > 0 ? { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth } : null,
              pressed ? { backgroundColor: colors.muted } : null,
            ]}
          >
            <View style={[styles.dot, { backgroundColor: leadStatusDots[option.status] }]} />
            <Text style={styles.name} weight={option.selected ? "600" : "400"}>{option.name}</Text>
            {option.selected ? <Icon name="check" size={18} color={colors.primary} /> : null}
          </Pressable>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing[4], paddingBottom: spacing[8], gap: spacing[3] },
  caption: { marginHorizontal: spacing[2] },
  group: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, overflow: "hidden" },
  option: { flexDirection: "row", alignItems: "center", gap: spacing[3], minHeight: minTouchTarget + 6, paddingHorizontal: spacing[4] },
  dot: { width: 10, height: 10, borderRadius: 5 },
  name: { flex: 1 },
});
