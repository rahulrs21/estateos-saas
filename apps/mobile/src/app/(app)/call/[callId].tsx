import { CALL_STATUS_LABELS, CALL_TYPE_LABELS } from "@estateos/shared/calls";
import { canonicalUuid, formatDubaiTime, formatLeadDate } from "@estateos/shared/leads";
import { numberChoice, type CallSubject, type MobileCallDetail } from "@estateos/shared/mobile";
import { router, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useCall, useCallHistory } from "@/api/calls";
import { ApiError } from "@/api/client";
import { TintedButton } from "@/components/ui/buttons";
import { Glyph } from "@/components/ui/glyph";
import { GroupedSection } from "@/components/ui/grouped-section";
import { HeroButton, HeroHeader } from "@/components/ui/hero-header";
import { ListRow } from "@/components/ui/list-row";
import { CardRow } from "@/components/ui/rich-form";
import { DetailSkeleton } from "@/components/ui/skeleton";
import { Text } from "@/components/ui/text";
import { callCustomer, callDirection, callLength, callTitle, SOURCE_LABELS } from "@/features/calls/call-model";
import { placeCall } from "@/features/calls/place-call";
import { useActiveCompany } from "@/features/company/active-company";
import { RichCard } from "@/features/leads/lead-detail-rich";
import { callUrl } from "@/lib/contact";
import { groundStyle, useColors } from "@/theme";
import { radius, space } from "@/theme/tokens";

const NOBODY: CallSubject = { kind: "LEAD", id: "" };

/** One call: who, how it went, the notes and what follows. The agent who handled it, or an owner or administrator, can edit it. */
export default function CallScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { callId = "" } = useLocalSearchParams<{ callId: string }>();
  const { company } = useActiveCompany();
  const detail = useCall(company.id, callId);
  const call = detail.data;
  const [refreshing, setRefreshing] = useState(false);

  const refresh = async () => {
    setRefreshing(true);
    try { await detail.refetch(); } finally { setRefreshing(false); }
  };

  return (
    <View style={[styles.fill, { backgroundColor: colors.groupedBackground }]}>
      <HeroHeader
        title={call ? callCustomer(call) : "Call"}
        titleLines={2}
        subtitle={call ? `${callTitle(call)} · ${formatLeadDate(call.startedAt, true)}` : " "}
        onBack={() => router.back()}
        actions={call?.canEdit ? <HeroButton symbol="compose" label="Edit" onPress={() => router.push({ pathname: "/call-edit", params: { callId } })} /> : undefined}
      />
      <View style={[styles.sheet, groundStyle(colors)]}>
        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: 32 + insets.bottom }]}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} enabled={Boolean(call)} tintColor={colors.secondaryLabel} />}
        >
          {call ? <Call call={call} /> : detail.isError ? (
            <GroupedSection footer={detail.error instanceof ApiError ? detail.error.message : "This call did not load."}>
              <ListRow title="Try Again" titleColor="tint" accessory="none" onPress={() => { void detail.refetch(); }} />
            </GroupedSection>
          ) : <DetailSkeleton label="Loading the call" />}
        </ScrollView>
      </View>
    </View>
  );
}

function Call({ call }: { call: MobileCallDetail }) {
  const colors = useColors();
  const { company } = useActiveCompany();
  const person = call.lead ?? call.contact;
  const subject = useMemo<CallSubject>(() => (call.lead ? { kind: "LEAD", id: canonicalUuid(call.lead.id) } : call.contact ? { kind: "CONTACT", id: canonicalUuid(call.contact.id) } : NOBODY), [call.lead, call.contact]);
  // Whether the number may be called: the button waits for the answer, so nobody dials unwarned.
  const history = useCallHistory(company.id, subject, Boolean(person)).data;
  const canCall = Boolean(person && history && callUrl(call.number));
  const openPerson = person
    ? () => (call.lead
      ? router.push({ pathname: "/lead/[leadId]", params: { leadId: subject.id } })
      : router.push({ pathname: "/contact/[contactId]", params: { contactId: subject.id } }))
    : undefined;
  const length = callLength(call.durationSeconds);
  return (
    <>
      {call.issues.length ? (
        <RichCard>
          <View style={styles.warning}>
            <Glyph name="warning" size={16} color={colors.overdueText} />
            <Text variant="subhead" weight="600" color="overdueText" style={styles.grow}>This call broke your company&apos;s calling rules</Text>
          </View>
          {call.issues.map(issue => <Text key={issue.code} variant="footnote" color="secondaryLabel">{issue.message}</Text>)}
        </RichCard>
      ) : null}

      <RichCard title="Customer" symbol="person">
        {person ? <CardRow title={person.fullName} value={call.lead ? "Lead" : "Contact"} onPress={openPerson} /> : <Text variant="subhead" color="secondaryLabel">Not linked to a lead or contact</Text>}
        {call.number ? <CardRow title="Number" value={call.number} /> : null}
        {canCall && person ? (
          <TintedButton
            title="Call Again"
            size="inline"
            onPress={() => placeCall({ subject: history?.subject.archived ? null : subject, name: person.fullName, phone: call.number, doNotCall: numberChoice(history, call.number)?.doNotCall })}
          />
        ) : null}
      </RichCard>

      <RichCard title="Notes" symbol="doc">
        {call.notes ? <Text variant="body" selectable>{call.notes}</Text> : <Text variant="subhead" color="secondaryLabel">No notes</Text>}
      </RichCard>

      <RichCard title="Follow-up" symbol="calendar">
        {call.followUp ? (
          <View>
            <Text variant="body" weight="600">{call.followUp.title}</Text>
            <Text variant="footnote" color="secondaryLabel">{`Due ${formatLeadDate(call.followUp.dueAt, true)} · ${call.followUp.status.toLowerCase()}`}</Text>
          </View>
        ) : call.followUpRequired ? (
          <>
            <Text variant="subhead" weight="600" color="overdueText">Needed, not scheduled yet</Text>
            {call.lead ? <TintedButton title="Schedule Follow-up" size="inline" onPress={() => router.push({ pathname: "/lead-follow-up", params: { leadId: subject.id } })} /> : null}
          </>
        ) : <Text variant="subhead" color="secondaryLabel">Not needed</Text>}
        {call.viewing ? <Text variant="footnote" color="secondaryLabel">{`Viewing ${formatLeadDate(call.viewing.scheduledAt, true)} · ${call.viewing.status.toLowerCase()}`}</Text> : null}
      </RichCard>

      <RichCard title="Details" symbol="phone">
        <CardRow title="Direction" value={callDirection(call)} />
        <CardRow title="Status" value={CALL_STATUS_LABELS[call.callStatus]} />
        {length ? <CardRow title="Length" value={length} /> : null}
        <CardRow title="Purpose" value={CALL_TYPE_LABELS[call.callType]} valueLines={2} />
        <CardRow title="Agent" value={call.agent} />
        {call.answeredAt ? <CardRow title="Answered" value={formatDubaiTime(call.answeredAt)} /> : null}
        {call.endedAt ? <CardRow title="Ended" value={formatDubaiTime(call.endedAt)} /> : null}
        {call.line ? <CardRow title="Company line" value={call.line.name ?? call.line.number} /> : null}
        <CardRow title="Recorded by" value={call.provider?.name ?? SOURCE_LABELS[call.source]} />
      </RichCard>

      <Text variant="footnote" color="secondaryLabel" style={styles.footnote}>Times are in Dubai. Recordings, transcripts and call summaries are on the EstateOS web app.</Text>
    </>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  grow: { flex: 1, minWidth: 0 },
  sheet: { flex: 1, marginTop: -24, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, overflow: "hidden" },
  content: { paddingHorizontal: space.screen, paddingTop: 20, gap: 14 },
  warning: { flexDirection: "row", alignItems: "center", gap: 8 },
  footnote: { textAlign: "center", marginTop: 4 },
});
