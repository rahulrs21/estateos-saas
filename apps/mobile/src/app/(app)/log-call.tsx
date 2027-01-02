import {
  CALL_DIRECTION_LABELS, CALL_DIRECTIONS, CALL_OUTCOME_LABELS, CALL_OUTCOMES, CALL_STATUS_LABELS, CALL_TYPE_LABELS, MANUAL_CALL_STATUSES, suppresses,
  type CallDirection, type CallOutcome, type CallType, type ManualCallStatus,
} from "@estateos/shared/calls";
import { formatDubaiShort } from "@estateos/shared/leads";
import { callLogRequest, callMinutes, callTypesFor, MAX_CALL_MINUTES, numberChoice, type CallSubject } from "@estateos/shared/mobile";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";

import { useCallHistory, useLogCall } from "@/api/calls";
import { ApiError } from "@/api/client";
import { FilterPill } from "@/components/ui/pill";
import { ChoicePills, FieldBox, FormCard } from "@/components/ui/rich-form";
import { RichSheet } from "@/components/ui/rich-sheet";
import { useActiveCompany } from "@/features/company/active-company";
import { useFinish } from "@/lib/action-done";
import { ask } from "@/lib/ask";
import { followUpPresets } from "@/lib/follow-up-presets";
import { requestId as newRequestId } from "@/lib/request-id";
import { useDiscardGuard } from "@/lib/use-discard-guard";

const NOTES_MAX = 4000;
/** When a call logged by hand took place; the web can set any time in the last 30 days. */
const AGO = [
  { minutes: 0, label: "Just now" }, { minutes: 30, label: "30 min ago" }, { minutes: 60, label: "1 hour ago" }, { minutes: 180, label: "3 hours ago" }, { minutes: 1440, label: "Yesterday" },
] as const;
const DIRECTIONS = CALL_DIRECTIONS.map(value => ({ value, label: CALL_DIRECTION_LABELS[value] }));

/**
 * Log a call made or taken on the phone. It opens by itself after a call started in the app
 * (features/calls/place-call), with the customer and the start time filled in, and from "Log a Call".
 */
export default function LogCallScreen() {
  const { kind, id = "", name = "", phone, startedAt } = useLocalSearchParams<{ kind?: string; id: string; name?: string; phone?: string; startedAt?: string }>();
  const { company } = useActiveCompany();
  const finish = useFinish();
  const subject = useMemo<CallSubject>(() => ({ kind: kind === "CONTACT" ? "CONTACT" : "LEAD", id }), [id, kind]);
  const history = useCallHistory(company.id, subject).data;
  const log = useLogCall(company.id, subject);
  const [now] = useState(() => new Date());
  // One ID for the whole visit: saving again after a lost answer cannot log the call twice.
  const [requestId] = useState(newRequestId);
  const presets = useMemo(() => followUpPresets(now), [now]);

  const [status, setStatus] = useState<ManualCallStatus | null>(null);
  const [outcome, setOutcome] = useState<CallOutcome | null>(null);
  const [direction, setDirection] = useState<CallDirection>("OUTBOUND");
  const [callType, setCallType] = useState<CallType>("FOLLOW_UP");
  const [ago, setAgo] = useState(0);
  const [minutes, setMinutes] = useState("");
  const [notes, setNotes] = useState("");
  const [followUpAt, setFollowUpAt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const answered = status === "COMPLETED";
  const badMinutes = answered && callMinutes(minutes) === null;
  const guard = useDiscardGuard(Boolean(status || notes.trim() || followUpAt), { title: "Discard this call?", message: "It will not be logged." });

  function turn(next: CallDirection) {
    setDirection(next);
    setCallType(next === "INBOUND" ? "INBOUND_ENQUIRY" : "FOLLOW_UP");
  }

  function save() {
    if (!status || log.isPending) return;
    if (badMinutes) { setError(`Enter whole minutes, up to ${MAX_CALL_MINUTES}.`); return; }
    setError(null);
    const start = startedAt && Number.isFinite(Date.parse(startedAt)) ? startedAt : new Date(now.getTime() - ago * 60_000).toISOString();
    log.mutate(callLogRequest(subject, requestId, {
      direction, callType, callStatus: status, outcome, startedAt: start, minutes, notes, number: numberChoice(history, phone)?.choice ?? "PRIMARY", followUpAt,
    }), {
      onSuccess: result => {
        guard.leave();
        const concerns = [
          ...result.issues.map(issue => issue.message),
          ...(result.followUp.error ? [`The follow-up was not scheduled: ${result.followUp.error}`] : []),
        ];
        finish(result.duplicate ? "This call was already logged" : "Call logged", () => {
          router.back();
          if (concerns.length) ask("Call logged, but check this", concerns.join("\n\n"));
        });
      },
      onError: failure => setError(failure instanceof ApiError ? failure.message : "The call could not be logged. Try again."),
    });
  }

  return (
    <RichSheet
      title="Log Call"
      subtitle={[name, startedAt ? formatDubaiShort(startedAt) : null].filter(Boolean).join(" · ") || "A call you made or took"}
      onClose={() => router.back()}
      message={error}
      action={{ title: "Log Call", busyLabel: "Saving", disabled: !status, busy: log.isPending, onPress: save }}
    >
      <Stack.Screen options={{ gestureEnabled: !guard.guarding }} />

      <FormCard symbol="phone" title="What Happened">
        <View style={styles.wrap} accessibilityRole="radiogroup">
          {MANUAL_CALL_STATUSES.map(value => <FilterPill key={value} choice label={CALL_STATUS_LABELS[value]} selected={status === value} onPress={() => setStatus(value)} />)}
        </View>
      </FormCard>

      {answered ? (
        <FormCard
          symbol="checkCircle"
          title="What They Said"
          footer={suppresses(outcome) ? (outcome === "OFFER_REJECTED" ? "This stops marketing calls to this number." : "This adds the number to your company's do-not-call list.") : undefined}
        >
          <View style={styles.wrap} accessibilityRole="radiogroup">
            {CALL_OUTCOMES.map(value => <FilterPill key={value} choice label={CALL_OUTCOME_LABELS[value]} selected={outcome === value} onPress={() => setOutcome(outcome === value ? null : value)} />)}
          </View>
          <FieldBox
            label="Length in minutes (optional)"
            value={minutes}
            onChangeText={value => { setMinutes(value); setError(null); }}
            keyboardType="number-pad"
            placeholder="5"
            maxLength={3}
            invalid={badMinutes}
            editable={!log.isPending}
          />
        </FormCard>
      ) : null}

      <FormCard symbol="doc" title="Notes" footer="Visible to members who can see this customer.">
        <FieldBox label="Notes" value={notes} onChangeText={setNotes} placeholder="What was discussed and agreed" multiline maxLength={NOTES_MAX} editable={!log.isPending} />
      </FormCard>

      {subject.kind === "LEAD" ? (
        <FormCard symbol="calendar" title="Follow Up" footer={followUpAt ? `${formatDubaiShort(followUpAt)}, Dubai time` : undefined}>
          <View style={styles.wrap} accessibilityRole="radiogroup">
            <FilterPill choice label="Not needed" selected={followUpAt === null} onPress={() => setFollowUpAt(null)} />
            {presets.map(preset => <FilterPill key={preset.key} choice label={preset.label} selected={followUpAt === preset.at} onPress={() => setFollowUpAt(preset.at)} />)}
          </View>
        </FormCard>
      ) : null}

      <FormCard symbol="clock" title="Details">
        <ChoicePills label="Direction" options={DIRECTIONS} value={direction} onChange={turn} />
        <View style={styles.wrap} accessibilityRole="radiogroup">
          {callTypesFor(direction).map(value => <FilterPill key={value} choice label={CALL_TYPE_LABELS[value]} selected={callType === value} onPress={() => setCallType(value)} />)}
        </View>
        {startedAt ? null : (
          <View style={styles.wrap} accessibilityRole="radiogroup">
            {AGO.map(item => <FilterPill key={item.minutes} choice label={item.label} selected={ago === item.minutes} onPress={() => setAgo(item.minutes)} />)}
          </View>
        )}
      </FormCard>
    </RichSheet>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
});
