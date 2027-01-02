import {
  videoCallCreateRequest, videoCallTitle, videoCallUpdateRequest, videoClient,
  type MobileLeadSummary, type MobileVideoCallDetail, type VideoCallDraft,
} from "@estateos/shared/mobile";
import { DURATIONS } from "@estateos/shared/video";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useRef, useState, type ComponentRef } from "react";
import { ActivityIndicator, StyleSheet, View, type ScrollView } from "react-native";

import { ApiError } from "@/api/client";
import { NO_LEAD_FILTERS, useLeadList } from "@/api/leads";
import { useCreateVideoCall, useUpdateVideoCall, useVideoCallDetail } from "@/api/video-calls";
import { Monogram } from "@/components/ui/avatar";
import { Glyph } from "@/components/ui/glyph";
import { FilterPill } from "@/components/ui/pill";
import { CardRow, ChoicePills, FieldBox, FormCard, SelectRow, SwitchRow } from "@/components/ui/rich-form";
import { RichSheet } from "@/components/ui/rich-sheet";
import { DetailSkeleton } from "@/components/ui/skeleton";
import { Text } from "@/components/ui/text";
import { useToast } from "@/components/ui/toast";
import { useActiveCompany } from "@/features/company/active-company";
import { leadRowInitials } from "@/features/leads/leads-model";
import { ChoiceStrip } from "@/features/meetings/choice-strip";
import { defaultStart, meetingTime, minutesLabel, passed, startChoices } from "@/features/meetings/meeting-model";
import { ColleagueList } from "@/features/video/colleague-list";
import { canJoinVideo } from "@/features/video/native";
import { explainUpdate, useVideoCall } from "@/features/video/video-call-provider";
import { useFinish } from "@/lib/action-done";
import { dubaiDateTime } from "@/lib/follow-up-presets";
import { requestId as newRequestId } from "@/lib/request-id";
import { uniqueById } from "@/lib/unique";
import { useDiscardGuard } from "@/lib/use-discard-guard";
import { useColors } from "@/theme";

const reason = (error: unknown, fallback: string) => (error instanceof ApiError ? error.message : fallback);

/** Starts or plans a video call, or (with `callId`) changes one that is still planned. */
export default function VideoCallFormScreen() {
  const params = useLocalSearchParams<{ callId?: string; type?: string; kind?: string; id?: string; name?: string; when?: string }>();
  const { callId = "" } = params;
  const { company } = useActiveCompany();
  const [now] = useState(() => new Date());
  const detail = useVideoCallDetail(company.id, callId);
  // The form keeps the call it opened with: saving over a newer version is refused, not silently done.
  const [opened, setOpened] = useState<MobileVideoCallDetail | null>(null);
  if (!opened && detail.data) setOpened(detail.data);

  if (!callId) return <CreateForm companyId={company.id} params={params} now={now} />;
  if (opened) return <EditForm companyId={company.id} call={opened} now={now} />;
  return (
    <RichSheet title="Edit Video Call" subtitle=" " onClose={() => router.back()} message={detail.isError ? reason(detail.error, "This video call did not load.") : null}>
      {detail.isError ? null : <DetailSkeleton label="Loading the video call" />}
    </RichSheet>
  );
}

function CreateForm({ companyId, params, now }: { companyId: string; params: { type?: string; kind?: string; id?: string; name?: string; when?: string }; now: Date }) {
  const toast = useToast();
  const finish = useFinish();
  const { join } = useVideoCall();
  const create = useCreateVideoCall(companyId);
  // One ID for the whole visit: tapping again after a lost answer cannot make a second call.
  const [requestId] = useState(newRequestId);
  const [initial] = useState<VideoCallDraft>(() => ({
    kind: params.type === "CLIENT" ? "CLIENT" : "TEAM",
    // This build cannot hold a call, but it can still plan one.
    startsAt: params.when === "LATER" || !canJoinVideo() ? defaultStart(now) : null,
    title: "",
    client: params.id ? { kind: params.kind === "CONTACT" ? "CONTACT" : "LEAD", id: params.id, name: params.name ?? "" } : null,
    inviteeIds: [],
    durationMinutes: 30,
    agenda: "",
    waitingRoom: true,
  }));
  return (
    <CallForm
      companyId={companyId}
      heading="New Video Call"
      subtitle={params.name ? `With ${params.name}` : "With colleagues or a client"}
      discard={{ title: "Discard this video call?", message: "Nothing has been started or planned." }}
      initial={initial}
      fixedClient={Boolean(params.id)}
      now={now}
      busy={create.isPending}
      onSubmit={async (draft, leave) => {
        const { id, notInvited } = await create.mutateAsync(videoCallCreateRequest(requestId, draft));
        leave();
        const open = () => router.replace({ pathname: "/video-call/[callId]", params: { callId: id } });
        if (draft.startsAt && !notInvited) { finish("Video call planned", open); return; }
        open();
        if (notInvited) toast(notInvited === 1 ? "One colleague could not be invited" : `${notInvited} colleagues could not be invited`, "error");
        if (!draft.startsAt) void join(id, { video: true });
      }}
    />
  );
}

function EditForm({ companyId, call, now }: { companyId: string; call: MobileVideoCallDetail; now: Date }) {
  const finish = useFinish();
  const update = useUpdateVideoCall(companyId, call.id);
  const [initial] = useState<VideoCallDraft>(() => {
    const client = call.client ? videoClient(call.client.href) : null;
    return { kind: call.kind, startsAt: call.startsAt, title: call.title, client: client && call.client ? { ...client, name: call.client.name } : null, inviteeIds: [], durationMinutes: call.durationMinutes, agenda: call.agenda ?? "", waitingRoom: call.waitingRoom };
  });
  return (
    <CallForm
      companyId={companyId}
      heading="Edit Video Call"
      subtitle={call.client ? `With ${call.client.name}` : "In Dubai time"}
      discard={{ title: "Discard your changes?", message: "The call stays as it was." }}
      initial={initial}
      now={now}
      busy={update.isPending}
      editing
      onSubmit={async (draft, leave) => {
        await update.mutateAsync(videoCallUpdateRequest(call.revision, { ...draft, startsAt: draft.startsAt ?? call.startsAt }));
        leave();
        finish("Video call updated", () => router.back());
      }}
    />
  );
}

function CallForm({ companyId, heading, subtitle, discard, initial, fixedClient = false, now, busy, editing = false, onSubmit }: {
  companyId: string; heading: string; subtitle: string; discard: { title: string; message: string }; initial: VideoCallDraft;
  /** Opened from a customer's page: the call is with them. */
  fixedClient?: boolean;
  now: Date; busy: boolean; editing?: boolean;
  /** `leave` lifts the question about unsaved work, once it is saved. */
  onSubmit: (draft: VideoCallDraft, leave: () => void) => Promise<void>;
}) {
  const colors = useColors();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const [draft, setDraft] = useState(initial);
  const [problem, setProblem] = useState<string | null>(null);
  const guard = useDiscardGuard(JSON.stringify(draft) !== JSON.stringify(initial), discard);
  const change = (next: Partial<VideoCallDraft>) => { setDraft(current => ({ ...current, ...next })); setProblem(null); };
  const { startsAt } = draft;
  const titleMissing = editing && !draft.title.trim();

  async function submit() {
    if (busy) return;
    if (titleMissing) { setProblem("Give the call a title."); scroll.current?.scrollTo({ y: 0 }); return; }
    // Starting would ring colleagues for a call this phone cannot join.
    if (!startsAt && !canJoinVideo()) { explainUpdate(); return; }
    if (startsAt && Date.parse(startsAt) <= Date.now()) { setProblem("Choose a time in the future."); scroll.current?.scrollTo({ y: 0 }); return; }
    setProblem(null);
    try { await onSubmit(draft, guard.leave); } catch (error) {
      setProblem(reason(error, "The video call could not be saved. Try again."));
      scroll.current?.scrollTo({ y: 0 });
    }
  }

  return (
    <RichSheet
      title={heading}
      subtitle={subtitle}
      onClose={() => router.back()}
      message={problem}
      scrollRef={scroll}
      action={{ title: editing ? "Save" : startsAt ? "Plan Call" : "Start Call", busyLabel: editing ? "Saving" : startsAt ? "Planning" : "Starting", busy, onPress: () => { void submit(); } }}
    >
      <Stack.Screen options={{ gestureEnabled: !guard.guarding }} />
      <FormCard symbol="video" title="Call" footer={draft.kind === "CLIENT" ? "Your client joins from a link you share. EstateOS sends them nothing." : undefined}>
        {editing || fixedClient ? null : (
          <ChoicePills label="Who with" options={[{ value: "TEAM", label: "Team" }, { value: "CLIENT", label: "Client" }]} value={draft.kind} onChange={kind => change({ kind })} />
        )}
        {editing ? null : (
          <ChoicePills label="When" options={[{ value: "NOW", label: "Start Now" }, { value: "LATER", label: "Schedule" }]} value={startsAt ? "LATER" : "NOW"} onChange={when => change({ startsAt: when === "NOW" ? null : startsAt ?? defaultStart(now) })} />
        )}
        <FieldBox label={editing ? "Title" : "Title (optional)"} value={draft.title} onChangeText={title => change({ title })} placeholder={editing ? "" : videoCallTitle(draft)} maxLength={160} editable={!busy} invalid={titleMissing} />
      </FormCard>

      {draft.kind === "CLIENT" && !fixedClient && !editing ? <ClientCard companyId={companyId} client={draft.client} onChange={client => change({ client })} disabled={busy} /> : null}

      {startsAt ? <WhenCard startsAt={startsAt} minutes={draft.durationMinutes} now={now} colors={{ face: colors.circleFill, ink: colors.tint }} onChange={change} /> : null}

      {editing ? null : (
        <FormCard symbol="people" title="Colleagues" footer={startsAt ? "They see the call in EstateOS and get a notification." : "Their EstateOS rings for a minute."}>
          <ColleagueList companyId={companyId} chosen={draft.inviteeIds} onChange={inviteeIds => change({ inviteeIds })} disabled={busy} />
        </FormCard>
      )}

      {startsAt ? (
        <FormCard symbol="doc" title="Agenda">
          <FieldBox label="Agenda (optional)" value={draft.agenda} onChangeText={agenda => change({ agenda })} placeholder="What to go through" multiline maxLength={2000} editable={!busy} />
        </FormCard>
      ) : null}

      <FormCard symbol="shield" title="Guests" footer="Someone with the link waits until a member of the call lets them in.">
        <SwitchRow title="Guests wait until you let them in" value={draft.waitingRoom} disabled={busy} onValueChange={waitingRoom => change({ waitingRoom })} />
      </FormCard>
    </RichSheet>
  );
}

function WhenCard({ startsAt, minutes, now, colors, onChange }: { startsAt: string; minutes: number; now: Date; colors: { face: string; ink: string }; onChange: (next: Partial<VideoCallDraft>) => void }) {
  const start = startChoices(startsAt, now);
  const lengths = (DURATIONS as readonly number[]).includes(minutes) ? DURATIONS : [...DURATIONS, minutes].sort((a, b) => a - b);
  const endsAt = new Date(Date.parse(startsAt) + minutes * 60_000).toISOString();
  function pickDay(day: number) {
    // Today, a time already past moves on to the next one that is not.
    const time = passed(day, start.minutes, now) ? start.times.find(option => !passed(day, option.minutes, now))?.minutes ?? start.minutes : start.minutes;
    onChange({ startsAt: dubaiDateTime(day, time, now) });
  }
  return (
    <FormCard symbol="calendar" title="When">
      <ChoiceStrip title="Day" options={start.days.map(day => ({ value: day.offset, label: day.label }))} value={start.day} onChange={pickDay} />
      <ChoiceStrip
        title="Time"
        options={start.times.map(time => ({ value: time.minutes, label: time.label }))}
        value={start.minutes}
        disabled={value => passed(start.day, value, now)}
        onChange={value => onChange({ startsAt: dubaiDateTime(start.day, value, now) })}
      />
      <Text variant="footnote" weight="600" color="secondaryLabel">Length</Text>
      <View style={styles.wrap} accessibilityRole="radiogroup" accessibilityLabel="Length">
        {lengths.map(value => <FilterPill key={value} choice label={minutesLabel(value)} selected={minutes === value} onPress={() => onChange({ durationMinutes: value })} />)}
      </View>
      <View style={[styles.summary, { backgroundColor: colors.face }]} accessibilityLiveRegion="polite">
        <Glyph name="calendar" size={16} color={colors.ink} />
        <Text variant="subhead" weight="600" style={styles.grow}>{`${meetingTime(startsAt, endsAt, now)} (Dubai time)`}</Text>
      </View>
    </FormCard>
  );
}

/** Links a client call to a lead the member can access. Contacts have their own "Call Now" on their page. */
function ClientCard({ companyId, client, disabled, onChange }: { companyId: string; client: VideoCallDraft["client"]; disabled: boolean; onChange: (client: VideoCallDraft["client"]) => void }) {
  const colors = useColors();
  const [text, setText] = useState("");
  const [search, setSearch] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setSearch(text.trim()), 350);
    return () => clearTimeout(timer);
  }, [text]);
  const filters = useMemo(() => ({ ...NO_LEAD_FILTERS, search }), [search]);
  const looking = search.length >= 2 && !client;
  const leads = useLeadList(companyId, filters, looking);
  const rows = looking ? uniqueById(leads.data?.pages.flatMap(page => page.leads) ?? []).slice(0, 6) : [];
  const choose = (lead: MobileLeadSummary) => { onChange({ kind: "LEAD", id: lead.id, name: lead.name }); setText(""); setSearch(""); };
  return (
    <FormCard symbol="person" title="Client" footer="Links the call to the lead and adds it to their activity.">
      {client ? <><CardRow title={client.name} value="Lead" /><CardRow title="Choose someone else" tone="tint" onPress={disabled ? undefined : () => onChange(null)} /></> : (
        <>
          <FieldBox label="Lead (optional)" accessibilityLabel="Search leads" value={text} onChangeText={setText} placeholder="Name, phone or email" autoCorrect={false} autoCapitalize="none" maxLength={120} editable={!disabled} leading={<Glyph name="search" size={16} color={colors.secondaryLabel} />} />
          {rows.map(lead => <SelectRow key={lead.id} title={lead.name} subtitle={lead.phone ?? lead.email} leading={<Monogram initials={leadRowInitials(lead.name) || null} size={36} tone="soft" />} selected={false} disabled={disabled} onPress={() => choose(lead)} />)}
          {looking && leads.isPending ? <ActivityIndicator color={colors.secondaryLabel} accessibilityLabel="Searching leads" /> : null}
          {looking && leads.isError && !rows.length ? <Text variant="footnote" color="secondaryLabel">{reason(leads.error, "Leads could not be searched. Try again.")}</Text> : null}
          {looking && leads.data && !rows.length ? <Text variant="footnote" color="secondaryLabel">No leads you can access match.</Text> : null}
        </>
      )}
    </FormCard>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  grow: { flex: 1, minWidth: 0 },
  summary: { flexDirection: "row", alignItems: "center", gap: 10, padding: 12, borderRadius: 14, borderCurve: "continuous" },
});
