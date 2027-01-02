import { INTEREST_LABELS, isOffered, leadPropertyTitle, type InterestStatus, type LeadProperties, type ShortlistItem } from "@estateos/shared/mobile";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { ApiError } from "@/api/client";
import { useLeadProperties, useSaveInterest } from "@/api/lead-properties";
import { FilterPill } from "@/components/ui/pill";
import { FieldBox, FormCard } from "@/components/ui/rich-form";
import { RichSheet } from "@/components/ui/rich-sheet";
import { DetailSkeleton } from "@/components/ui/skeleton";
import { useActiveCompany } from "@/features/company/active-company";
import { useFinish } from "@/lib/action-done";
import { useDiscardGuard } from "@/lib/use-discard-guard";

const CHOICES = ["SAVED", "INTERESTED", "NOT_INTERESTED"] as const satisfies readonly InterestStatus[];

/** What the customer thinks of a shortlisted property. */
export default function LeadShortlistItemScreen() {
  const { leadId = "", propertyId = "" } = useLocalSearchParams<{ leadId: string; propertyId: string }>();
  const { company } = useActiveCompany();
  const query = useLeadProperties(company.id, leadId);
  // The form keeps the version it opened with, so a change made elsewhere is refused, not overwritten.
  const [opened, setOpened] = useState<{ data: LeadProperties; item: ShortlistItem } | null>(null);
  const item = query.data?.shortlist.find(row => row.propertyId === propertyId && row.status !== "REMOVED");
  if (!opened && query.data && item) setOpened({ data: query.data, item });
  if (opened) return <Form companyId={company.id} leadId={leadId} data={opened.data} item={opened.item} />;
  const message = query.isError ? (query.error instanceof ApiError ? query.error.message : "This property did not load.") : query.data ? "This property is no longer on the shortlist." : null;
  return (
    <RichSheet title="Interest and Feedback" subtitle=" " onClose={() => router.back()} message={message}>
      {message ? null : <DetailSkeleton label="Loading the property" />}
    </RichSheet>
  );
}

function Form({ companyId, leadId, data, item }: { companyId: string; leadId: string; data: LeadProperties; item: ShortlistItem }) {
  const finish = useFinish();
  const save = useSaveInterest(companyId, leadId);
  const offered = isOffered(item.property);
  const [status, setStatus] = useState<InterestStatus>(offered ? item.status : "NOT_INTERESTED");
  const [notes, setNotes] = useState(item.notes ?? "");
  const [error, setError] = useState<string | null>(null);
  const guard = useDiscardGuard(notes.trim() !== (item.notes ?? "") || (offered && status !== item.status), { title: "Discard your changes?", message: "The shortlist stays as it was." });

  function submit() {
    if (save.isPending) return;
    setError(null);
    save.mutate({ propertyId: item.propertyId, status, notes, from: data }, {
      onSuccess: () => { guard.leave(); finish("Shortlist updated", () => router.back()); },
      onError: failure => setError(failure instanceof ApiError ? failure.message : "The shortlist could not be saved. Try again."),
    });
  }

  return (
    <RichSheet title="Interest and Feedback" subtitle={leadPropertyTitle(item.property)} onClose={() => router.back()} message={error} action={{ title: "Save", busyLabel: "Saving", busy: save.isPending, onPress: submit }}>
      <Stack.Screen options={{ gestureEnabled: !guard.guarding }} />
      <FormCard symbol="target" title="Interest" footer={offered ? undefined : "This property is no longer available, so it can only be marked as not interested, or removed from the shortlist."}>
        <View style={styles.choices} accessibilityRole="radiogroup">
          {CHOICES.map(choice => (
            <FilterPill key={choice} choice label={INTEREST_LABELS[choice]} selected={status === choice} disabled={!offered && choice !== "NOT_INTERESTED"} onPress={() => setStatus(choice)} />
          ))}
        </View>
      </FormCard>
      <FormCard symbol="doc" title="Feedback" footer="Seen only inside your company.">
        <FieldBox label="What the customer said" value={notes} onChangeText={setNotes} placeholder="Liked the view, wants a lower floor" multiline maxLength={4000} editable={!save.isPending} />
      </FormCard>
    </RichSheet>
  );
}

const styles = StyleSheet.create({ choices: { flexDirection: "row", flexWrap: "wrap", gap: 8 } });
