import {
  awaitsResult, leadPropertyTitle, VIEWING_CONFIRMATION_LABELS, VIEWING_OUTCOME_LABELS, VIEWING_RESULT_LABELS, VIEWING_RESULTS, viewingAttendees, viewingUpdateRequest,
  type LeadProperties, type LeadViewing, type ViewingConfirmation, type ViewingForm,
} from "@estateos/shared/mobile";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useRef, useState, type ComponentRef } from "react";
import { StyleSheet, View, type ScrollView } from "react-native";

import { ApiError } from "@/api/client";
import { useLeadProperties, useUpdateViewing } from "@/api/lead-properties";
import { useActionSheet } from "@/components/ui/action-sheet";
import { FilterPill } from "@/components/ui/pill";
import { ChoiceBox, FieldBox, FormCard, SwitchRow } from "@/components/ui/rich-form";
import { RichSheet } from "@/components/ui/rich-sheet";
import { DetailSkeleton } from "@/components/ui/skeleton";
import { useActiveCompany } from "@/features/company/active-company";
import { defaultReminder, reminderIso } from "@/features/leads/new-lead-model";
import { WhenPicker } from "@/features/leads/when-picker";
import { useFinish } from "@/lib/action-done";
import { dueLabel } from "@/lib/dates";
import { useDiscardGuard } from "@/lib/use-discard-guard";

const IMPRESSIONS = ["POSITIVE", "NEUTRAL", "NEGATIVE"] as const;
const CONFIRMATIONS = Object.keys(VIEWING_CONFIRMATION_LABELS) as ViewingConfirmation[];

/** How a property viewing went, or the customer's answer while it is still planned. */
export default function ViewingUpdateScreen() {
  const { leadId = "", viewingId = "" } = useLocalSearchParams<{ leadId: string; viewingId: string }>();
  const { company } = useActiveCompany();
  const query = useLeadProperties(company.id, leadId);
  // The form keeps the version it opened with, so a change made elsewhere is refused, not overwritten.
  const [opened, setOpened] = useState<{ data: LeadProperties; viewing: LeadViewing } | null>(null);
  const viewing = query.data?.viewings.find(row => row.id === viewingId);
  if (!opened && query.data && viewing?.status === "SCHEDULED") setOpened({ data: query.data, viewing });
  if (opened) return <Form companyId={company.id} leadId={leadId} data={opened.data} viewing={opened.viewing} />;
  const message = query.isError
    ? (query.error instanceof ApiError ? query.error.message : "This viewing did not load.")
    : query.data ? (viewing ? "This viewing already has a result, which cannot be changed." : "This viewing is no longer available.") : null;
  return (
    <RichSheet title="Viewing" subtitle=" " onClose={() => router.back()} message={message}>
      {message ? null : <DetailSkeleton label="Loading the viewing" />}
    </RichSheet>
  );
}

function Form({ companyId, leadId, data, viewing }: { companyId: string; leadId: string; data: LeadProperties; viewing: LeadViewing }) {
  const finish = useFinish();
  const { show, sheet } = useActionSheet();
  const update = useUpdateViewing(companyId, leadId, viewing.id);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const [now] = useState(() => new Date());
  const past = awaitsResult(viewing, now);
  const attendees = viewingAttendees(data, viewing);
  const [initial] = useState<Omit<ViewingForm, "followUp">>(() => ({
    // A viewing still to come most likely needs the customer's answer; one that has passed needs a choice.
    result: past ? null : "PLANNED",
    confirmation: viewing.customerConfirmation,
    impression: null,
    notes: viewing.viewingNotes ?? "",
    attendeeId: viewing.assignedMembershipId ?? attendees.find(member => member.id === data.leadAssignedMembershipId)?.id ?? attendees[0]?.id ?? null,
  }));
  const [form, setForm] = useState(initial);
  const [followUp, setFollowUp] = useState(false);
  const [title, setTitle] = useState("Follow up after the viewing");
  const [when, setWhen] = useState(() => defaultReminder(now));
  const [error, setError] = useState<string | null>(null);
  const guard = useDiscardGuard(followUp || JSON.stringify(form) !== JSON.stringify(initial), { title: "Discard your changes?", message: "The viewing stays as it was." });
  const set = (change: Partial<typeof form>) => { setForm(current => ({ ...current, ...change })); setError(null); };
  const closing = form.result !== null && form.result !== "PLANNED";
  const attendee = attendees.find(member => member.id === form.attendeeId)?.name ?? "No one available";

  function fail(message: string) {
    setError(message);
    scroll.current?.scrollTo({ y: 0, animated: true });
  }
  function submit() {
    if (update.isPending) return;
    const request = viewingUpdateRequest(leadId, viewing, { ...form, followUp: followUp && closing ? { title: title.trim(), dueAt: reminderIso(when.day, when.hour) } : null });
    if (!request.ok) { fail(request.message); return; }
    setError(null);
    update.mutate(request.body, {
      onSuccess: () => { guard.leave(); finish(closing ? "Viewing result saved" : "Viewing updated", () => router.back()); },
      onError: failure => fail(failure instanceof ApiError ? failure.message : "The viewing could not be saved. Try again."),
    });
  }

  return (
    <RichSheet
      title={past ? "Viewing Result" : "Update Viewing"}
      subtitle={`${leadPropertyTitle(viewing.property)} · ${dueLabel(viewing.scheduledAt, now)}`}
      onClose={() => router.back()}
      message={error}
      scrollRef={scroll}
      action={{ title: "Save", busyLabel: "Saving", busy: update.isPending, disabled: !form.result, onPress: submit }}
    >
      <Stack.Screen options={{ gestureEnabled: !guard.guarding }} />
      <FormCard symbol="calendar" title={past ? "How did it go?" : "Status"} footer={closing ? "Once saved, this cannot be changed." : undefined}>
        <View style={styles.choices} accessibilityRole="radiogroup">
          {VIEWING_RESULTS.map(result => <FilterPill key={result} choice label={VIEWING_RESULT_LABELS[result]} selected={form.result === result} onPress={() => set({ result })} />)}
        </View>
      </FormCard>

      {form.result === "PLANNED" ? (
        <FormCard symbol="person" title="Customer's Answer">
          <View style={styles.choices} accessibilityRole="radiogroup">
            {CONFIRMATIONS.map(value => <FilterPill key={value} choice label={VIEWING_CONFIRMATION_LABELS[value]} selected={form.confirmation === value} onPress={() => set({ confirmation: value })} />)}
          </View>
        </FormCard>
      ) : null}

      {form.result === "COMPLETED" ? (
        <FormCard symbol="target" title="Impression" footer="Optional.">
          <View style={styles.choices} accessibilityRole="radiogroup">
            {IMPRESSIONS.map(value => (
              <FilterPill key={value} choice label={VIEWING_OUTCOME_LABELS[value]} selected={form.impression === value} onPress={() => set({ impression: form.impression === value ? null : value })} />
            ))}
          </View>
        </FormCard>
      ) : null}

      <FormCard symbol="doc" title="Notes" footer="Seen only inside your company.">
        <FieldBox label={closing ? "What was said" : "Viewing notes"} value={form.notes} onChangeText={notes => set({ notes })} placeholder="What the customer thought, and what comes next" multiline maxLength={4000} editable={!update.isPending} />
        {attendees.length > 1 ? (
          <ChoiceBox
            label="Attending"
            value={attendee}
            onPress={() => show({ title: "Attending", actions: attendees.map(member => ({ label: member.name, selected: member.id === form.attendeeId, onPress: () => set({ attendeeId: member.id }) })) })}
          />
        ) : null}
      </FormCard>

      {closing ? (
        <FormCard symbol="checkCircle" title="Next Step" footer={followUp ? `Dubai time. For ${attendee}.` : undefined}>
          <SwitchRow title="Schedule a follow-up" value={followUp} onValueChange={value => { setFollowUp(value); setError(null); }} />
          {followUp ? (
            <>
              <FieldBox label="What to do" value={title} onChangeText={setTitle} maxLength={500} editable={!update.isPending} invalid={!title.trim()} />
              <WhenPicker title="When" name="Follow-up" now={now} value={when} onChange={setWhen} show={show} />
            </>
          ) : null}
        </FormCard>
      ) : null}
      {sheet}
    </RichSheet>
  );
}

const styles = StyleSheet.create({ choices: { flexDirection: "row", flexWrap: "wrap", gap: 8 } });
