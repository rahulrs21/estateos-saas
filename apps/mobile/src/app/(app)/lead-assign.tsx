import { canOverrideClosedLead, canReassignLead, closedLeadStatuses, DEFAULT_ASSIGNMENT_REASON, leadAssignmentInputSchema } from "@estateos/shared/leads";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";

import { ApiError } from "@/api/client";
import { useAssignLead, useLead } from "@/api/leads";
import { Monogram } from "@/components/ui/avatar";
import { Glyph } from "@/components/ui/glyph";
import { FieldBox, FormCard, SelectRow, SwitchRow } from "@/components/ui/rich-form";
import { RichSheet } from "@/components/ui/rich-sheet";
import { Text } from "@/components/ui/text";
import { useActiveCompany } from "@/features/company/active-company";
import { leadRowInitials } from "@/features/leads/leads-model";
import { useFinish } from "@/lib/action-done";
import { useColors } from "@/theme";

const close = () => router.back();

/** Reassigns a lead, with a recorded reason. Same choices and rules as the web's assignment form. */
export default function LeadAssignScreen() {
  const { leadId = "" } = useLocalSearchParams<{ leadId: string }>();
  const { company } = useActiveCompany();
  const colors = useColors();
  const detail = useLead(company.id, leadId);
  const data = detail.data;
  if (!data) {
    return (
      <RichSheet title="Assign Lead" subtitle="Choose who works on it" onClose={close}>
        <View style={styles.state}>
          {detail.isPending ? <ActivityIndicator color={colors.secondaryLabel} accessibilityLabel="Loading the lead" /> : <Text variant="subhead" color="secondaryLabel">This lead is unavailable</Text>}
        </View>
      </RichSheet>
    );
  }
  if (!canReassignLead({ canManageAssignments: data.canManageAssignments, archived: Boolean(data.lead.archivedAt) })) {
    return (
      <RichSheet title="Assign Lead" subtitle={data.lead.name} onClose={close}>
        <FormCard symbol="person" title="You cannot reassign this lead">
          <Text variant="subhead" color="secondaryLabel">
            {data.lead.archivedAt ? "This lead is archived." : "An owner, administrator or a manager with access to this lead can change its assignment."}
          </Text>
        </FormCard>
      </RichSheet>
    );
  }
  return <AssignForm data={data} />;
}

function AssignForm({ data }: { data: NonNullable<ReturnType<typeof useLead>["data"]> }) {
  const colors = useColors();
  const { lead } = data;
  const assign = useAssignLead(data.companyId, lead.id);
  const finish = useFinish();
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
        onSuccess: () => finish(parsed.data.assignedMembershipId ? "Lead assigned" : "Lead unassigned", close, { quiet: true }),
        onError: failure => setError(failure instanceof ApiError ? failure.message : "The assignment could not be saved. Try again."),
      },
    );
  }

  return (
    <RichSheet
      title="Assign Lead"
      subtitle={`Choose who works on ${lead.name}`}
      onClose={close}
      message={error}
      action={{ title: "Save Assignment", busyLabel: "Saving", disabled: choice === current, busy: assign.isPending, onPress: save }}
    >
      <FormCard symbol="person" title="Agent" footer="Only active agents in this company are listed.">
        <View style={styles.options} accessibilityRole="radiogroup">
          {options.map(option => (
            <SelectRow
              key={option.id ?? "unassigned"}
              title={option.name}
              subtitle={option.id === current ? "Current" : null}
              accessibilityLabel={option.id === current ? `${option.name}, current` : option.name}
              leading={option.id
                ? <Monogram initials={leadRowInitials(option.name)} size={36} tone="soft" />
                : <View style={[styles.none, { backgroundColor: colors.surface }]}><Glyph name="person" size={16} color={colors.secondaryLabel} /></View>}
              selected={option.id === choice}
              disabled={assign.isPending}
              onPress={() => { setChoice(option.id); setError(null); }}
            />
          ))}
        </View>
      </FormCard>

      <FormCard symbol="doc" title="Reason" footer="Kept in the lead's history.">
        <FieldBox label="Reason" value={reason} onChangeText={value => { setReason(value); setError(null); }} maxLength={500} editable={!assign.isPending} invalid={Boolean(error)} />
      </FormCard>

      {closed ? (
        <FormCard symbol="warning" title="Closed lead">
          {canOverride ? (
            <SwitchRow title="Allow this explicit reassignment on a closed lead" value={overrideClosed} onValueChange={setOverrideClosed} disabled={assign.isPending} />
          ) : (
            <Text variant="subhead" color="secondaryLabel">This lead is closed. Only an owner or administrator can reassign it.</Text>
          )}
        </FormCard>
      ) : null}
    </RichSheet>
  );
}

const styles = StyleSheet.create({
  options: { gap: 8 },
  none: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  state: { minHeight: 200, alignItems: "center", justifyContent: "center" },
});
