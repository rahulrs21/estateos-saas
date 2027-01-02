import { CALL_OUTCOME_LABELS, CALL_OUTCOMES, suppresses, type CallOutcome } from "@estateos/shared/calls";
import { formatLeadDate } from "@estateos/shared/leads";
import { callUpdateRequest, type MobileCallDetail } from "@estateos/shared/mobile";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { useCall, useUpdateCall } from "@/api/calls";
import { ApiError } from "@/api/client";
import { FilterPill } from "@/components/ui/pill";
import { FieldBox, FormCard, SwitchRow } from "@/components/ui/rich-form";
import { RichSheet } from "@/components/ui/rich-sheet";
import { DetailSkeleton } from "@/components/ui/skeleton";
import { callCustomer } from "@/features/calls/call-model";
import { useActiveCompany } from "@/features/company/active-company";
import { useFinish } from "@/lib/action-done";
import { useDiscardGuard } from "@/lib/use-discard-guard";

/** What the agent recorded about a call: the outcome (answered calls only), the notes and whether a follow-up is needed. */
export default function CallEditScreen() {
  const { callId = "" } = useLocalSearchParams<{ callId: string }>();
  const { company } = useActiveCompany();
  const detail = useCall(company.id, callId);
  // The form keeps the call it opened with: saving over a newer version is refused, not silently done.
  const [opened, setOpened] = useState<MobileCallDetail | null>(null);
  if (!opened && detail.data) setOpened(detail.data);
  if (opened) return <Form call={opened} callId={callId} companyId={company.id} />;
  return (
    <RichSheet title="Edit Call" subtitle=" " onClose={() => router.back()} message={detail.isError ? (detail.error instanceof ApiError ? detail.error.message : "This call did not load.") : null}>
      {detail.isError ? null : <DetailSkeleton label="Loading the call" />}
    </RichSheet>
  );
}

function Form({ call, callId, companyId }: { call: MobileCallDetail; callId: string; companyId: string }) {
  const finish = useFinish();
  const update = useUpdateCall(companyId, callId);
  const [outcome, setOutcome] = useState<CallOutcome | null>(call.outcome);
  const [notes, setNotes] = useState(call.notes ?? "");
  const [followUp, setFollowUp] = useState(call.followUpRequired);
  const [error, setError] = useState<string | null>(null);
  const dirty = outcome !== call.outcome || notes.trim() !== (call.notes ?? "").trim() || followUp !== call.followUpRequired;
  const guard = useDiscardGuard(dirty, { title: "Discard your changes?", message: "The call stays as it was." });

  function save() {
    if (update.isPending) return;
    setError(null);
    update.mutate(callUpdateRequest(call, { outcome, notes, followUpRequired: followUp }), {
      onSuccess: () => { guard.leave(); finish("Call updated", () => router.back()); },
      onError: failure => setError(failure instanceof ApiError ? failure.message : "The call could not be saved. Try again."),
    });
  }

  return (
    <RichSheet
      title="Edit Call"
      subtitle={`${callCustomer(call)} · ${formatLeadDate(call.startedAt, true)}`}
      onClose={() => router.back()}
      message={error}
      action={{ title: "Save", busyLabel: "Saving", disabled: !dirty || !call.canEdit, busy: update.isPending, onPress: save }}
    >
      <Stack.Screen options={{ gestureEnabled: !guard.guarding }} />
      {call.callStatus === "COMPLETED" ? (
        <FormCard
          symbol="checkCircle"
          title="What They Said"
          footer={suppresses(outcome) && outcome !== call.outcome ? (outcome === "OFFER_REJECTED" ? "This stops marketing calls to this number." : "This adds the number to your company's do-not-call list.") : undefined}
        >
          <View style={styles.wrap} accessibilityRole="radiogroup">
            {CALL_OUTCOMES.map(value => <FilterPill key={value} choice label={CALL_OUTCOME_LABELS[value]} selected={outcome === value} onPress={() => setOutcome(outcome === value ? null : value)} />)}
          </View>
        </FormCard>
      ) : null}
      <FormCard symbol="doc" title="Notes" footer="Visible to members who can see this customer.">
        <FieldBox label="Notes" value={notes} onChangeText={setNotes} placeholder="What was discussed and agreed" multiline maxLength={4000} editable={!update.isPending} />
      </FormCard>
      <FormCard symbol="calendar" title="Follow Up">
        <SwitchRow title="Follow-up needed" value={followUp} onValueChange={setFollowUp} disabled={update.isPending} />
      </FormCard>
    </RichSheet>
  );
}

const styles = StyleSheet.create({ wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 } });
