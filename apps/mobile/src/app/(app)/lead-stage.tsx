import { canChangeLeadStage, leadStageChoice, type LeadStageOption } from "@estateos/shared/leads";
import { leadStatusDots } from "@estateos/shared/tokens";
import { router, useLocalSearchParams } from "expo-router";
import { ActivityIndicator, ScrollView, StyleSheet, View } from "react-native";

import { useLead, useMoveLeadStage } from "@/api/leads";
import { Glyph } from "@/components/ui/glyph";
import { PressScale } from "@/components/ui/press-scale";
import { Text } from "@/components/ui/text";
import { useActiveCompany } from "@/features/company/active-company";
import { useColors } from "@/theme";
import { radius, space } from "@/theme/tokens";

/** Moves a lead along its pipeline, in a sheet that fits its content. Same choices and rules as the web. */
export default function LeadStageSheet() {
  const { leadId = "" } = useLocalSearchParams<{ leadId: string }>();
  const { company } = useActiveCompany();
  const colors = useColors();
  const detail = useLead(company.id, leadId);
  const move = useMoveLeadStage(company.id, leadId);

  if (!detail.data) {
    return (
      <View style={[styles.state, { backgroundColor: colors.groupedBackground }]}>
        {detail.isPending ? <ActivityIndicator color={colors.secondaryLabel} accessibilityLabel="Loading the stages" /> : <Text variant="subhead" color="secondaryLabel">This lead is unavailable</Text>}
      </View>
    );
  }
  const { lead, pipelines } = detail.data;
  const choice = leadStageChoice(lead, pipelines);
  const editable = canChangeLeadStage(choice);

  function choose(option: LeadStageOption) {
    if (!option.selected && editable) move.mutate({ choice, option });
    router.back();
  }

  return (
    <ScrollView style={{ backgroundColor: colors.groupedBackground }} contentContainerStyle={styles.content}>
      <Text variant="title3" accessibilityRole="header">Change Stage</Text>
      <Text variant="subhead" color="secondaryLabel">
        {editable ? `Move ${lead.name} to another stage.` : "This lead's stage can no longer change."}
      </Text>
      <View style={styles.options} accessibilityRole="radiogroup">
        {choice.options.map(option => (
          <PressScale
            key={option.id}
            scaleTo={0.98}
            accessibilityRole="radio"
            accessibilityState={{ checked: option.selected, disabled: !editable }}
            accessibilityLabel={option.name}
            disabled={!editable}
            onPress={() => choose(option)}
            style={[styles.option, { backgroundColor: option.selected ? colors.circleFill : colors.surface, borderColor: option.selected ? colors.tint : "transparent" }]}
          >
            <View style={[styles.dot, { backgroundColor: leadStatusDots[option.status] }]} />
            <Text variant="body" weight={option.selected ? "600" : "400"} style={styles.name}>{option.name}</Text>
            {option.selected ? <Glyph name="checkmark" size={16} color={colors.tint} weight="semibold" /> : null}
          </PressScale>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.screen, paddingTop: 22, paddingBottom: 32, gap: 6 },
  options: { gap: 8, marginTop: 12 },
  option: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 52, paddingHorizontal: 16, borderRadius: radius.richCard, borderCurve: "continuous", borderWidth: 1.5 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  name: { flex: 1 },
  state: { minHeight: 160, alignItems: "center", justifyContent: "center", padding: space.screen },
});
