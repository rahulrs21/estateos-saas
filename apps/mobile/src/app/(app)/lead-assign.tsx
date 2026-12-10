import { canOverrideClosedLead, canReassignLead, closedLeadStatuses, DEFAULT_ASSIGNMENT_REASON, leadAssignmentInputSchema } from "@estateos/shared/leads";
import { minTouchTarget, radius, spacing } from "@estateos/shared/tokens";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Switch, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ApiError } from "@/api/client";
import { useAssignLead, useLead } from "@/api/leads";
import { Avatar } from "@/design/avatar";
import { Button } from "@/design/button";
import { Icon } from "@/design/icon";
import { EmptyState } from "@/design/states";
import { Text } from "@/design/text";
import { TextField } from "@/design/text-field";
import { useTheme } from "@/design/theme";
import { useActiveCompany } from "@/features/company/active-company";

/** Reassigns a lead, with a recorded reason. Same choices and rules as the web's assignment form. */
export default function LeadAssignScreen() {
  const { leadId = "" } = useLocalSearchParams<{ leadId: string }>();
  const { company } = useActiveCompany();
  const detail = useLead(company.id, leadId);
  const data = detail.data;
  if (!data) return <EmptyState icon="leads" title="This lead is unavailable" />;
  if (!canReassignLead({ canManageAssignments: data.canManageAssignments, archived: Boolean(data.lead.archivedAt) })) {
    return (
      <EmptyState
        icon="person"
        title="You cannot reassign this lead"
        message={data.lead.archivedAt ? "This lead is archived." : "An owner, administrator or a manager with access to this lead can change its assignment."}
      />
    );
  }
  return <AssignForm data={data} />;
}

function AssignForm({ data }: { data: NonNullable<ReturnType<typeof useLead>["data"]> }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { lead } = data;
  const assign = useAssignLead(data.companyId, lead.id);
  const current = lead.assignee?.id ?? null;
  const [choice, setChoice] = useState<string | null>(current);
  const [reason, setReason] = useState(DEFAULT_ASSIGNMENT_REASON);
  const [overrideClosed, setOverrideClosed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const closed = closedLeadStatuses.includes(lead.status);
  const canOverride = closed && canOverrideClosedLead(data.role);
  const options = [{ id: null, name: "Unassigned" }, ...data.assignees];

  function save() {
    if (assign.isPending) return;
    const parsed = leadAssignmentInputSchema.safeParse({ leadId: lead.id, assignedMembershipId: choice, reason, overrideClosed: canOverride && overrideClosed });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.path[0] === "reason" ? "Enter a reason of up to 500 characters." : "Choose an active member of this company.");
      return;
    }
    setError(null);
    assign.mutate(
      { assignedMembershipId: parsed.data.assignedMembershipId, reason: parsed.data.reason, overrideClosed: parsed.data.overrideClosed },
      {
        onSuccess: () => router.back(),
        onError: failure => setError(failure instanceof ApiError ? failure.message : "The assignment could not be saved. Try again."),
      },
    );
  }

  return (
    <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text tone="muted">Choose who works on {lead.name}. Only active agents in this company are listed.</Text>
        <View style={[styles.group, { backgroundColor: colors.card, borderColor: colors.border }]} accessibilityRole="radiogroup">
          {options.map((option, index) => {
            const checked = option.id === choice;
            return (
              <Pressable
                key={option.id ?? "unassigned"}
                accessibilityRole="radio"
                accessibilityState={{ checked, disabled: assign.isPending }}
                accessibilityLabel={option.id === current ? `${option.name}, current` : option.name}
                disabled={assign.isPending}
                onPress={() => { setChoice(option.id); setError(null); }}
                style={({ pressed }) => [
                  styles.option,
                  index > 0 ? { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth } : null,
                  pressed ? { backgroundColor: colors.muted } : null,
                ]}
              >
                {option.id ? <Avatar name={option.name} size={32} /> : <View style={[styles.none, { backgroundColor: colors.muted }]}><Icon name="person" size={16} color={colors.mutedForeground} /></View>}
                <View style={styles.name}>
                  <Text weight={checked ? "600" : "400"} numberOfLines={1}>{option.name}</Text>
                  {option.id === current ? <Text variant="caption" tone="muted">Current</Text> : null}
                </View>
                {checked ? <Icon name="check" size={18} color={colors.primary} /> : null}
              </Pressable>
            );
          })}
        </View>

        <TextField label="Reason" value={reason} onChangeText={value => { setReason(value); setError(null); }} maxLength={500} editable={!assign.isPending} />

        {closed ? (
          canOverride ? (
            <View style={styles.override}>
              <Text style={styles.overrideText}>Allow this explicit reassignment on a closed lead</Text>
              <Switch
                value={overrideClosed}
                onValueChange={setOverrideClosed}
                accessibilityLabel="Allow this explicit reassignment on a closed lead"
                trackColor={{ true: colors.primary, false: colors.input }}
                disabled={assign.isPending}
              />
            </View>
          ) : (
            <Text variant="footnote" tone="muted">This lead is closed. Only an owner or administrator can reassign it.</Text>
          )
        ) : null}

        {error ? <Text variant="footnote" tone="destructive" accessibilityRole="alert">{error}</Text> : null}
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: insets.bottom + spacing[3], borderTopColor: colors.border }]}>
        <Button title="Save assignment" loading={assign.isPending} disabled={choice === current} onPress={save} />
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { padding: spacing[4], gap: spacing[5] },
  group: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, overflow: "hidden" },
  option: { flexDirection: "row", alignItems: "center", gap: spacing[3], minHeight: minTouchTarget + 10, paddingHorizontal: spacing[4] },
  none: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  name: { flex: 1, minWidth: 0 },
  override: { flexDirection: "row", alignItems: "center", gap: spacing[3] },
  overrideText: { flex: 1 },
  footer: { paddingHorizontal: spacing[4], paddingTop: spacing[3], borderTopWidth: StyleSheet.hairlineWidth },
});
