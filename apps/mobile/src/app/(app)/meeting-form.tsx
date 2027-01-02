import { MEETING_PROVIDER_LABELS, MEETING_PROVIDERS, needsLink } from "@estateos/shared/meetings";
import {
  MAX_MEETING_ATTENDEES, MEETING_MINUTES, meetingCreateRequest, meetingDraftOf, meetingDraftProblem, meetingUpdateRequest,
  type CallSubject, type MeetingAttendee, type MeetingDraft, type MobileMeetingDetail,
} from "@estateos/shared/mobile";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useMemo, useRef, useState, type ComponentRef } from "react";
import { StyleSheet, View, type ScrollView } from "react-native";

import { ApiError } from "@/api/client";
import { useCreateMeeting, useMeeting, useMeetingAttendees, useUpdateMeeting } from "@/api/meetings";
import { Glyph } from "@/components/ui/glyph";
import { FilterPill } from "@/components/ui/pill";
import { FieldBox, FormCard, SwitchRow } from "@/components/ui/rich-form";
import { RichSheet } from "@/components/ui/rich-sheet";
import { DetailSkeleton } from "@/components/ui/skeleton";
import { Text } from "@/components/ui/text";
import { useToast } from "@/components/ui/toast";
import { useActiveCompany } from "@/features/company/active-company";
import { ChoiceStrip } from "@/features/meetings/choice-strip";
import { defaultStart, meetingTime, minutesLabel, passed, startChoices } from "@/features/meetings/meeting-model";
import { useFinish } from "@/lib/action-done";
import { dubaiDateTime } from "@/lib/follow-up-presets";
import { addToCalendar } from "@/lib/phone-cards";
import { requestId as newRequestId } from "@/lib/request-id";
import { useDiscardGuard } from "@/lib/use-discard-guard";
import { useColors } from "@/theme";

/** Schedules a meeting with a lead or contact, or (with `meetingId`) changes one that is still planned. */
export default function MeetingFormScreen() {
  const { meetingId = "", kind, id = "", name = "" } = useLocalSearchParams<{ meetingId?: string; kind?: string; id?: string; name?: string }>();
  const { company } = useActiveCompany();
  const subject = useMemo<CallSubject>(() => ({ kind: kind === "CONTACT" ? "CONTACT" : "LEAD", id }), [id, kind]);
  const detail = useMeeting(company.id, meetingId);
  const colleagues = useMeetingAttendees(company.id, !meetingId);
  const [now] = useState(() => new Date());
  // The form keeps the meeting it opened with: saving over a newer version is refused, not silently done.
  const [opened, setOpened] = useState<MobileMeetingDetail | null>(null);
  if (!opened && detail.data) setOpened(detail.data);

  if (!meetingId) return <CreateForm companyId={company.id} subject={subject} name={name} now={now} attendees={(colleagues.data ?? []).filter(person => !person.isYou)} />;
  if (opened) return <EditForm companyId={company.id} meeting={opened} meetingId={meetingId} now={now} />;
  return (
    <RichSheet title="Edit Meeting" subtitle=" " onClose={() => router.back()} message={detail.isError ? reason(detail.error, "This meeting did not load.") : null}>
      {detail.isError ? null : <DetailSkeleton label="Loading the meeting" />}
    </RichSheet>
  );
}

const reason = (error: unknown, fallback: string) => (error instanceof ApiError ? error.message : fallback);

function CreateForm({ companyId, subject, name, now, attendees }: { companyId: string; subject: CallSubject; name: string; now: Date; attendees: MeetingAttendee[] }) {
  const create = useCreateMeeting(companyId);
  // One ID for the whole visit: saving again after a lost answer cannot schedule it twice.
  const [requestId] = useState(newRequestId);
  const [initial] = useState<MeetingDraft>(() => ({ title: "Property consultation", provider: "GOOGLE_MEET", link: "", location: "", startsAt: defaultStart(now), minutes: 30, agenda: "", attendeeIds: [] }));
  return (
    <MeetingForm
      heading="Schedule Meeting"
      subtitle={name ? `With ${name}` : "In Dubai time"}
      submitLabel="Schedule Meeting"
      discard={{ title: "Discard this meeting?", message: "It will not be scheduled." }}
      initial={initial}
      attendees={attendees}
      now={now}
      busy={create.isPending}
      save={draft => create.mutateAsync(meetingCreateRequest(subject, requestId, draft)).then(result => result.id)}
      saved="Meeting scheduled"
      customer={name}
    />
  );
}

function EditForm({ companyId, meeting, meetingId, now }: { companyId: string; meeting: MobileMeetingDetail; meetingId: string; now: Date }) {
  const update = useUpdateMeeting(companyId, meetingId);
  const [initial] = useState(() => meetingDraftOf(meeting));
  // A colleague who can no longer be invited stays on the list, so saving does not take them off unseen.
  const attendees = useMemo(() => {
    const options = meeting.attendeeOptions.filter(option => option.id !== meeting.organizerMembershipId);
    const known = new Set(options.map(option => option.id));
    const others = meeting.attendees.filter(row => !known.has(row.membershipId) && row.membershipId !== meeting.organizerMembershipId);
    return [...options, ...others.map(row => ({ id: row.membershipId, name: row.membership.userProfile?.displayName ?? "Team member", isYou: false }))];
  }, [meeting]);
  const customer = meeting.lead?.fullName ?? meeting.contact?.fullName ?? "";
  return (
    <MeetingForm
      heading="Edit Meeting"
      subtitle={customer ? `With ${customer}` : "In Dubai time"}
      submitLabel="Save"
      discard={{ title: "Discard your changes?", message: "The meeting stays as it was." }}
      initial={initial}
      attendees={attendees}
      now={now}
      busy={update.isPending}
      save={draft => update.mutateAsync(meetingUpdateRequest(meeting, draft)).then(() => meetingId)}
      saved="Meeting updated"
      customer={customer}
      editing
    />
  );
}

function MeetingForm({ heading, subtitle, submitLabel, discard, initial, attendees, now, busy, save, saved, customer, editing = false }: {
  heading: string; subtitle: string; submitLabel: string; discard: { title: string; message: string };
  initial: MeetingDraft; attendees: readonly MeetingAttendee[]; now: Date; busy: boolean;
  /** Answers the meeting's ID. */
  save: (draft: MeetingDraft) => Promise<string>;
  saved: string; customer: string; editing?: boolean;
}) {
  const colors = useColors();
  const toast = useToast();
  const finish = useFinish();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const [draft, setDraft] = useState(initial);
  const [calendar, setCalendar] = useState(false);
  const [problem, setProblem] = useState<{ field: "title" | "link" | null; message: string } | null>(null);
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial);
  const guard = useDiscardGuard(dirty, discard);
  const change = (next: Partial<MeetingDraft>) => { setDraft(current => ({ ...current, ...next })); setProblem(null); };

  const online = needsLink(draft.provider);
  const start = startChoices(draft.startsAt, now);
  const endsAt = new Date(Date.parse(draft.startsAt) + draft.minutes * 60_000).toISOString();
  const lengths = MEETING_MINUTES.some(value => value === draft.minutes) ? MEETING_MINUTES : [...MEETING_MINUTES, draft.minutes].sort((a, b) => a - b);
  const full = draft.attendeeIds.length >= MAX_MEETING_ATTENDEES;

  function pickDay(day: number) {
    // Today, a time already past moves on to the next one that is not.
    const minutes = passed(day, start.minutes, now) ? start.times.find(time => !passed(day, time.minutes, now))?.minutes ?? start.minutes : start.minutes;
    change({ startsAt: dubaiDateTime(day, minutes, now) });
  }

  function submit() {
    if (busy) return;
    const refusal = meetingDraftProblem(draft);
    if (refusal) { setProblem(refusal); scroll.current?.scrollTo({ y: 0, animated: true }); return; }
    setProblem(null);
    save(draft).then(meetingId => {
      guard.leave();
      finish(saved, () => {
        router.back();
        if (!calendar) return;
        addToCalendar({ id: meetingId, title: customer ? `${draft.title.trim()} (${customer})` : draft.title.trim(), startsAt: draft.startsAt, minutes: draft.minutes, location: (online ? draft.link : draft.location).trim() || null, notes: draft.agenda.trim() || null, reminder: 15 })
          .catch(() => toast("Saved, but this phone could not open its calendar", "error"));
      });
    }, failure => {
      setProblem({ field: null, message: reason(failure, "The meeting could not be saved. Try again.") });
      scroll.current?.scrollTo({ y: 0, animated: true });
    });
  }

  return (
    <RichSheet
      title={heading}
      subtitle={subtitle}
      onClose={() => router.back()}
      message={problem && !problem.field ? problem.message : null}
      action={{ title: submitLabel, busyLabel: "Saving", disabled: editing && !dirty, busy, onPress: submit }}
      scrollRef={scroll}
    >
      <Stack.Screen options={{ gestureEnabled: !guard.guarding }} />

      <FormCard symbol="video" title="Meeting" footer="Nothing is sent to the customer. Share the details with them yourself.">
        <FieldBox label="Title" value={draft.title} onChangeText={title => change({ title })} maxLength={160} editable={!busy} error={problem?.field === "title" ? problem.message : null} />
        <View style={styles.wrap} accessibilityRole="radiogroup" accessibilityLabel="Meeting type">
          {MEETING_PROVIDERS.map(value => <FilterPill key={value} choice label={MEETING_PROVIDER_LABELS[value]} selected={draft.provider === value} onPress={() => change({ provider: value })} />)}
        </View>
        {online ? (
          <FieldBox
            label="Meeting link" value={draft.link} onChangeText={link => change({ link })} placeholder="https://" maxLength={490} editable={!busy}
            keyboardType="url" autoCapitalize="none" autoCorrect={false} error={problem?.field === "link" ? problem.message : null}
          />
        ) : (
          <FieldBox label={draft.provider === "PHONE" ? "Phone details (optional)" : "Location (optional)"} value={draft.location} onChangeText={location => change({ location })} maxLength={200} editable={!busy} />
        )}
      </FormCard>

      <FormCard symbol="calendar" title="When">
        <ChoiceStrip title="Day" options={start.days.map(day => ({ value: day.offset, label: day.label }))} value={start.day} onChange={pickDay} />
        <ChoiceStrip
          title="Time"
          options={start.times.map(time => ({ value: time.minutes, label: time.label }))}
          value={start.minutes}
          disabled={minutes => passed(start.day, minutes, now)}
          onChange={minutes => change({ startsAt: dubaiDateTime(start.day, minutes, now) })}
        />
        <Text variant="footnote" weight="600" color="secondaryLabel">Length</Text>
        <View style={styles.wrap} accessibilityRole="radiogroup" accessibilityLabel="Length">
          {lengths.map(value => <FilterPill key={value} choice label={minutesLabel(value)} selected={draft.minutes === value} onPress={() => change({ minutes: value })} />)}
        </View>
        <View style={[styles.summary, { backgroundColor: colors.circleFill }]} accessibilityLiveRegion="polite">
          <Glyph name="calendar" size={16} color={colors.tint} />
          <Text variant="subhead" weight="600" style={styles.grow}>{`${meetingTime(draft.startsAt, endsAt, now)} (Dubai time)`}</Text>
        </View>
        <SwitchRow title="Add to my phone's calendar" symbol="calendarFill" value={calendar} onValueChange={setCalendar} disabled={busy} />
      </FormCard>

      <FormCard symbol="doc" title="Agenda">
        <FieldBox label="Agenda (optional)" value={draft.agenda} onChangeText={agenda => change({ agenda })} placeholder="What to go through" multiline maxLength={2000} editable={!busy} />
      </FormCard>

      {attendees.length ? (
        <FormCard symbol="people" title="Colleagues" footer={full ? `Up to ${MAX_MEETING_ATTENDEES} colleagues.` : "They see the meeting in EstateOS."}>
          {attendees.map(person => {
            const invited = draft.attendeeIds.includes(person.id);
            return (
              <SwitchRow
                key={person.id}
                title={person.name}
                value={invited}
                disabled={busy || (full && !invited)}
                onValueChange={on => change({ attendeeIds: on ? [...draft.attendeeIds, person.id] : draft.attendeeIds.filter(value => value !== person.id) })}
              />
            );
          })}
        </FormCard>
      ) : null}
    </RichSheet>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  grow: { flex: 1, minWidth: 0 },
  summary: { flexDirection: "row", alignItems: "center", gap: 10, padding: 12, borderRadius: 14, borderCurve: "continuous" },
});
