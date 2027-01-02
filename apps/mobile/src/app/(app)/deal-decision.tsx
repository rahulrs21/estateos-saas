import { DEAL_DECISION_TEXT, DEAL_DECISIONS, DEAL_NOTE_MAX, dealDecisionEffect, dealDecisionRequest, dealDecisions, LOST_REASON_OPTIONS, type DealDecision, type MobileDealDetail } from "@estateos/shared/mobile";
import type { DealLostReason } from "@estateos/shared/deals";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { ApiError } from "@/api/client";
import { useChangeDeal, useDeal } from "@/api/deals";
import { FilterPill } from "@/components/ui/pill";
import { FieldBox, FormCard, SwitchRow } from "@/components/ui/rich-form";
import { RichSheet } from "@/components/ui/rich-sheet";
import { useActiveCompany } from "@/features/company/active-company";
import { DealSheetLoading } from "@/features/deals/deal-sheet-loading";
import { useFinish } from "@/lib/action-done";
import { useDiscardGuard } from "@/lib/use-discard-guard";

/** Closing a deal that fell through, declining a request, or reopening: each with a note for the history. */
export default function DealDecisionScreen() {
  const { dealId = "", decision: asked } = useLocalSearchParams<{ dealId: string; decision: string }>();
  const { company } = useActiveCompany();
  const query = useDeal(company.id, dealId);
  const decision = DEAL_DECISIONS.find(value => value === asked) ?? "LOSE";
  const [opened, setOpened] = useState<MobileDealDetail | null>(null);
  const allowed = query.data ? dealDecisions(query.data.deal, query.data.administers).includes(decision) : false;
  if (!opened && query.data && allowed) setOpened(query.data);
  if (opened) return <Form companyId={company.id} dealId={dealId} deal={opened.deal} decision={decision} />;
  return <DealSheetLoading title={DEAL_DECISION_TEXT[decision].title} query={query} refused={query.data ? "This is no longer possible for this deal." : null} />;
}

function Form({ companyId, dealId, deal, decision }: { companyId: string; dealId: string; deal: MobileDealDetail["deal"]; decision: DealDecision }) {
  const finish = useFinish();
  const change = useChangeDeal(companyId, dealId);
  const [reason, setReason] = useState<DealLostReason | null>(null);
  const [note, setNote] = useState("");
  const [loseLead, setLoseLead] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const guard = useDiscardGuard(reason !== null || note.trim() !== "" || loseLead, { title: "Leave without saving?", message: "The deal stays as it is." });
  const text = DEAL_DECISION_TEXT[decision];

  function save() {
    if (change.isPending) return;
    const request = dealDecisionRequest(decision, deal.revision, { reason, note, loseLead, acceptMissing: false });
    if (!request.ok) { setError(request.message); return; }
    setError(null);
    change.mutate({ path: request.path, body: request.body }, {
      onSuccess: () => { guard.leave(); finish(text.done, () => router.back()); },
      onError: failure => setError(failure instanceof ApiError ? failure.message : "The deal could not be saved. Try again."),
    });
  }

  return (
    <RichSheet title={text.title} subtitle={`${deal.client} · ${deal.reference}`} onClose={() => router.back()} message={error} action={{ danger: decision === "LOSE", title: text.button, busyLabel: "Saving", busy: change.isPending, onPress: save }}>
      <Stack.Screen options={{ gestureEnabled: !guard.guarding }} />
      {decision === "LOSE" ? (
        <FormCard symbol="flag" title="Why?" footer={dealDecisionEffect(deal, decision)}>
          <View style={styles.choices} accessibilityRole="radiogroup">
            {LOST_REASON_OPTIONS.map(option => <FilterPill key={option.value} choice label={option.label} selected={reason === option.value} onPress={() => { setReason(option.value); setError(null); }} />)}
          </View>
        </FormCard>
      ) : null}
      <FormCard symbol="doc" title={decision === "DECLINE" ? "What is missing?" : "Note"} footer={decision === "LOSE" ? "Optional." : dealDecisionEffect(deal, decision)}>
        <FieldBox label={decision === "DECLINE" ? "The agent sees this" : "Kept in the deal's history"} value={note} onChangeText={setNote} multiline maxLength={DEAL_NOTE_MAX} editable={!change.isPending} />
      </FormCard>
      {decision === "LOSE" && deal.lead.canLose ? (
        <FormCard symbol="person" title="The Lead" footer={`Leave this off to keep working with ${deal.client}.`}>
          <SwitchRow title="Also mark the lead as Lost" value={loseLead} onValueChange={setLoseLead} disabled={change.isPending} />
        </FormCard>
      ) : null}
    </RichSheet>
  );
}

const styles = StyleSheet.create({ choices: { flexDirection: "row", flexWrap: "wrap", gap: 8 } });
