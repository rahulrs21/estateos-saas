import { canonicalUuid, formatLeadDate } from "@estateos/shared/leads";
import { MEETING_PROVIDER_LABELS, MEETING_STATUS_LABELS } from "@estateos/shared/meetings";
import { customerOf, type MobileMeetingDetail } from "@estateos/shared/mobile";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Linking, RefreshControl, ScrollView, Share, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ApiError } from "@/api/client";
import { useDecideSuggestion, useMeeting, useMeetingStatus, useSummarizeMeeting, type SuggestionDecision } from "@/api/meetings";
import { useActionSheet } from "@/components/ui/action-sheet";
import { PrimaryButton, TintedButton } from "@/components/ui/buttons";
import { HeroButton, HeroHeader } from "@/components/ui/hero-header";
import { LoadProblem } from "@/components/ui/load-problem";
import { NoInternet, OfflineNote, waitsForInternet } from "@/components/ui/offline";
import { CardRow } from "@/components/ui/rich-form";
import { DetailSkeleton } from "@/components/ui/skeleton";
import { Text } from "@/components/ui/text";
import { useToast } from "@/components/ui/toast";
import { useActiveCompany } from "@/features/company/active-company";
import { RichCard } from "@/features/leads/lead-detail-rich";
import { meetingState, meetingTime, providerSymbol } from "@/features/meetings/meeting-model";
import { MeetingSummaryCard } from "@/features/meetings/meeting-summary-card";
import { ask } from "@/lib/ask";
import { followUpPresets } from "@/lib/follow-up-presets";
import { addToCalendar } from "@/lib/phone-cards";
import { groundStyle, useColors } from "@/theme";
import { radius, space } from "@/theme/tokens";

const reason = (error: unknown, fallback: string) => (error instanceof ApiError ? error.message : fallback);

/** One meeting: when, how to join, who comes, its notes and how it ended. The organizer, or an owner or administrator, changes it. */
export default function MeetingScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { meetingId = "" } = useLocalSearchParams<{ meetingId: string }>();
  const { company } = useActiveCompany();
  const detail = useMeeting(company.id, meetingId);
  const meeting = detail.data;
  const [refreshing, setRefreshing] = useState(false);
  const [now] = useState(() => new Date());
  const planned = meeting?.status === "SCHEDULED";

  const refresh = async () => {
    setRefreshing(true);
    try { await detail.refetch(); } finally { setRefreshing(false); }
  };

  return (
    <View style={[styles.fill, { backgroundColor: colors.groupedBackground }]}>
      <HeroHeader
        title={meeting?.title ?? "Meeting"}
        titleLines={2}
        subtitle={meeting ? meetingTime(meeting.startsAt, meeting.endsAt, now) : " "}
        onBack={() => router.back()}
        actions={meeting?.canEdit && planned ? <HeroButton symbol="compose" label="Edit" onPress={() => router.push({ pathname: "/meeting-form", params: { meetingId } })} /> : undefined}
      />
      <View style={[styles.sheet, groundStyle(colors)]}>
        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: 32 + insets.bottom }]}
          refreshControl={<RefreshControl refreshing={refreshing && detail.fetchStatus !== "paused"} onRefresh={refresh} enabled={Boolean(meeting)} tintColor={colors.secondaryLabel} />}
        >
          <OfflineNote query={detail} />
          {meeting ? <Meeting meeting={meeting} meetingId={meetingId} companyId={company.id} now={now} /> : detail.isError ? (
            <LoadProblem record="meeting" error={detail.error} onRetry={() => { void detail.refetch(); }} />
          ) : waitsForInternet(detail) ? <NoInternet onRetry={() => { void detail.refetch(); }} /> : <DetailSkeleton label="Loading the meeting" />}
        </ScrollView>
      </View>
    </View>
  );
}

function Meeting({ meeting, meetingId, companyId, now }: { meeting: MobileMeetingDetail; meetingId: string; companyId: string; now: Date }) {
  const toast = useToast();
  const status = useMeetingStatus(companyId, meetingId);
  const summarize = useSummarizeMeeting(companyId, meetingId);
  const decide = useDecideSuggestion(companyId, meetingId);
  const { show, sheet } = useActionSheet();
  const planned = meeting.status === "SCHEDULED";
  const person = meeting.lead ?? meeting.contact;
  const customer = customerOf(meeting);
  const provider = MEETING_PROVIDER_LABELS[meeting.provider];
  const link = meeting.meetingUrl;
  const state = meetingState(meeting, now);
  const minutes = Math.round((Date.parse(meeting.endsAt) - Date.parse(meeting.startsAt)) / 60_000);

  const openPerson = person
    ? () => (meeting.lead
      ? router.push({ pathname: "/lead/[leadId]", params: { leadId: canonicalUuid(person.id) } })
      : router.push({ pathname: "/contact/[contactId]", params: { contactId: canonicalUuid(person.id) } }))
    : undefined;
  const join = () => { if (link) Linking.openURL(link).catch(() => toast("This phone could not open the link", "error")); };
  const share = () => {
    // The member sends it themselves, from the app they choose.
    Share.share({ message: [meeting.title, `${meetingTime(meeting.startsAt, meeting.endsAt, now)} (Dubai time)`, link ?? meeting.location].filter(Boolean).join("\n") }).catch(() => undefined);
  };
  const end = (outcome: "NO_SHOW" | "CANCELLED") => status.mutate({ expectedRevision: meeting.revision, status: outcome }, {
    onSuccess: () => toast(outcome === "CANCELLED" ? "Meeting cancelled" : "Marked as not attended"),
    onError: error => ask("The meeting was not changed", reason(error, "Try again in a moment.")),
  });
  const choose = (decision: SuggestionDecision) => decide.mutate(decision, {
    onSuccess: () => toast(decision.action === "ACCEPT" ? "Follow-up scheduled" : "Suggestion dismissed"),
    onError: error => ask("The suggestion was not saved", reason(error, "Try again in a moment.")),
  });

  return (
    <>
      <RichCard title={provider} symbol={providerSymbol(meeting.provider)} accessory={<Text variant="footnote" weight="600" color="secondaryLabel">{state ?? MEETING_STATUS_LABELS[meeting.status]}</Text>}>
        {link && planned ? <PrimaryButton title={meeting.provider === "OTHER" ? "Join Meeting" : `Join in ${provider}`} size="inline" onPress={join} /> : null}
        {meeting.location ? <Text variant="body" selectable>{meeting.location}</Text> : null}
        {planned ? (
          <View style={styles.buttons}>
            <TintedButton title="Share" size="inline" grow onPress={share} accessibilityHint="Sends the time and link from an app you choose" />
            <TintedButton
              title="Add to Calendar"
              size="inline"
              grow
              accessibilityHint="Opens your phone's calendar"
              onPress={() => {
                addToCalendar({ id: meetingId, title: customer ? `${meeting.title} (${customer})` : meeting.title, startsAt: meeting.startsAt, minutes, location: link ?? meeting.location, notes: meeting.agenda, reminder: 15 })
                  .catch(() => toast("This phone could not open its calendar", "error"));
              }}
            />
          </View>
        ) : null}
      </RichCard>

      {meeting.canEdit && planned ? (
        <RichCard title="How Did It Go?" symbol="checkCircle">
          <TintedButton title="Mark as Held" size="inline" disabled={status.isPending} onPress={() => router.push({ pathname: "/meeting-held", params: { meetingId } })} />
          <CardRow title="Customer did not attend" tone="tint" onPress={() => ask("Customer did not attend?", "This closes the meeting and cannot be undone.", [
            { text: "Keep Meeting", style: "cancel" },
            { text: "Did Not Attend", main: true, onPress: () => end("NO_SHOW") },
          ])} />
          <CardRow title="Cancel meeting" tone="destructive" onPress={() => ask("Cancel this meeting?", "It cannot be undone. The customer is not told, so let them know yourself.", [
            { text: "Keep Meeting", style: "cancel" },
            { text: "Cancel Meeting", style: "destructive", onPress: () => end("CANCELLED") },
          ])} />
        </RichCard>
      ) : null}

      <RichCard title="People" symbol="people">
        {person ? <CardRow title={person.fullName} value={meeting.lead ? "Lead" : "Contact"} onPress={openPerson} /> : null}
        <CardRow title="Organizer" value={meeting.organizerMembership.userProfile?.displayName ?? "Team member"} />
        {meeting.attendees.map(row => <CardRow key={row.membershipId} title={row.membership.userProfile?.displayName ?? "Team member"} value="Invited" />)}
      </RichCard>

      {meeting.agenda ? <RichCard title="Agenda" symbol="doc"><Text variant="body" selectable>{meeting.agenda}</Text></RichCard> : null}
      {meeting.notes || meeting.status === "COMPLETED" ? (
        <RichCard title="Notes" symbol="doc">
          {meeting.notes ? <Text variant="body" selectable>{meeting.notes}</Text> : <Text variant="subhead" color="secondaryLabel">No notes</Text>}
        </RichCard>
      ) : null}

      <MeetingSummaryCard
        meeting={meeting}
        request={{ busy: summarize.isPending, error: summarize.error ? reason(summarize.error, "The summary could not be written. Try again.") : null, run: () => summarize.mutate() }}
        deciding={decide.isPending}
        onDecide={choose}
        onFollowUp={(index, title) => show({
          title,
          actions: followUpPresets(new Date()).map(preset => ({ label: `${preset.label}, ${preset.when}`, onPress: () => choose({ index, action: "ACCEPT", followUpAt: preset.at }) })),
        })}
      />

      <Text variant="footnote" color="secondaryLabel" style={styles.footnote}>{`Times are in Dubai. ${formatLeadDate(meeting.startsAt)}.`}</Text>
      {sheet}
    </>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  sheet: { flex: 1, marginTop: -24, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, overflow: "hidden" },
  content: { paddingHorizontal: space.screen, paddingTop: 20, gap: 14 },
  buttons: { flexDirection: "row", gap: 8 },
  footnote: { textAlign: "center", marginTop: 4 },
});
