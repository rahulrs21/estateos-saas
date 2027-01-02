import { videoClient, type MobileVideoCallDetail } from "@estateos/shared/mobile";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ApiError } from "@/api/client";
import { useVideoCallAction, useVideoCallDetail, type VideoCallAction } from "@/api/video-calls";
import { PrimaryButton, TintedButton } from "@/components/ui/buttons";
import { HeroButton, HeroHeader } from "@/components/ui/hero-header";
import { LoadProblem } from "@/components/ui/load-problem";
import { NoInternet, OfflineNote, waitsForInternet } from "@/components/ui/offline";
import { CardRow, SwitchRow } from "@/components/ui/rich-form";
import { DetailSkeleton } from "@/components/ui/skeleton";
import { Text } from "@/components/ui/text";
import { useToast } from "@/components/ui/toast";
import { useActiveCompany } from "@/features/company/active-company";
import { RichCard } from "@/features/leads/lead-detail-rich";
import { callWhen, inviteeState } from "@/features/video/call-model";
import { shareLink } from "@/features/video/call-panels";
import { useVideoCall } from "@/features/video/video-call-provider";
import { ask } from "@/lib/ask";
import { groundStyle, useColors } from "@/theme";
import { radius, space } from "@/theme/tokens";

/** One video call: join it, share its link, and see who came. The host runs it, and on a client call an owner or administrator too. */
export default function VideoCallScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { callId = "" } = useLocalSearchParams<{ callId: string }>();
  const { company } = useActiveCompany();
  const detail = useVideoCallDetail(company.id, callId);
  const call = detail.data;
  const [refreshing, setRefreshing] = useState(false);
  const [now] = useState(() => new Date());
  const refresh = async () => {
    setRefreshing(true);
    try { await detail.refetch(); } finally { setRefreshing(false); }
  };
  return (
    <View style={[styles.fill, { backgroundColor: colors.groupedBackground }]}>
      <HeroHeader
        title={call?.title ?? "Video Call"}
        titleLines={2}
        subtitle={call ? callWhen(call, now) : " "}
        onBack={() => router.back()}
        actions={call?.canManage && call.status === "SCHEDULED" ? <HeroButton symbol="compose" label="Edit" onPress={() => router.push({ pathname: "/video-call-form", params: { callId } })} /> : undefined}
      />
      <View style={[styles.sheet, groundStyle(colors)]}>
        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: 32 + insets.bottom }]}
          refreshControl={<RefreshControl refreshing={refreshing && detail.fetchStatus !== "paused"} onRefresh={refresh} enabled={Boolean(call)} tintColor={colors.secondaryLabel} />}
        >
          <OfflineNote query={detail} />
          {call ? <Call call={call} companyId={company.id} /> : detail.isError ? (
            <LoadProblem record="video call" error={detail.error} onRetry={() => { void detail.refetch(); }} />
          ) : waitsForInternet(detail) ? <NoInternet onRetry={() => { void detail.refetch(); }} /> : <DetailSkeleton label="Loading the video call" />}
        </ScrollView>
      </View>
    </View>
  );
}

function Call({ call, companyId }: { call: MobileVideoCallDetail; companyId: string }) {
  const toast = useToast();
  const { activeId, joiningId, join } = useVideoCall();
  const action = useVideoCallAction(companyId, call.id);
  const live = call.status === "LIVE";
  const open = live || call.status === "SCHEDULED";
  const inIt = activeId === call.id;
  const client = call.client ? videoClient(call.client.href) : null;
  const guests = call.guests.filter(guest => guest.joinedAt);
  // While the server answers, the switches show what was tapped.
  const link = action.isPending && action.variables?.type === "link" ? action.variables : call;

  const act = (input: VideoCallAction, done: string) => action.mutate(input, {
    onSuccess: () => toast(done),
    onError: error => ask("The call was not changed", error instanceof ApiError ? error.message : "Try again in a moment."),
  });
  const openClient = client ? () => (client.kind === "LEAD"
    ? router.push({ pathname: "/lead/[leadId]", params: { leadId: client.id } })
    : router.push({ pathname: "/contact/[contactId]", params: { contactId: client.id } })) : undefined;

  return (
    <>
      <RichCard title={call.kind === "TEAM" ? "Team Call" : "Client Call"} symbol="video" accessory={<Text variant="footnote" weight="600" color={live ? "successText" : "secondaryLabel"}>{live ? "Live" : call.status === "SCHEDULED" ? "Scheduled" : call.status === "ENDED" ? "Ended" : "Cancelled"}</Text>}>
        {open && !call.configured ? <Text variant="subhead" color="secondaryLabel">Video calls are not set up yet on your EstateOS server.</Text> : null}
        {open && call.configured ? (
          inIt ? <PrimaryButton title="Return to the Call" size="inline" onPress={() => { void join(call.id, { video: true }); }} /> : (
            <>
              <PrimaryButton title={live ? "Join with Video" : "Start with Video"} size="inline" busyLabel="Joining" loading={joiningId === call.id} disabled={joiningId !== null} onPress={() => { void join(call.id, { video: true }); }} />
              <TintedButton title={live ? "Join with Audio Only" : "Start with Audio Only"} size="inline" disabled={joiningId !== null} onPress={() => { void join(call.id, { video: false }); }} />
              {activeId ? <Text variant="footnote" color="secondaryLabel">Joining leaves the call you are in.</Text> : null}
            </>
          )
        ) : null}
        {!open ? <Text variant="subhead" color="secondaryLabel">{call.status === "ENDED" ? "This call has ended." : "This call was cancelled."}</Text> : null}
        {call.canManage && live ? (
          <CardRow title="End call for everyone" tone="destructive" onPress={() => ask("End the call for everyone?", "Everyone is disconnected, and the client link stops working.", [
            { text: "Keep Call", style: "cancel" },
            { text: "End Call", style: "destructive", onPress: () => act({ type: "end" }, "Call ended") },
          ])} />
        ) : null}
        {call.canManage && call.status === "SCHEDULED" ? (
          <CardRow title="Cancel call" tone="destructive" onPress={() => ask("Cancel this video call?", call.link ? "It cannot be undone, and the client link stops working. The client is not told, so let them know yourself." : "It cannot be undone. Those invited see it as cancelled in EstateOS.", [
            { text: "Keep Call", style: "cancel" },
            { text: "Cancel Call", style: "destructive", onPress: () => act({ type: "cancel" }, "Call cancelled") },
          ])} />
        ) : null}
      </RichCard>

      {open && call.configured && (call.kind === "CLIENT" || call.canManage) ? (
        <RichCard title="Client Link" symbol="share">
          <Text variant="subhead" color="secondaryLabel">{call.link ? "Anyone with this link can ask to join, with no app or account. EstateOS sends nothing: share it yourself." : "Guests cannot join this call with a link."}</Text>
          {call.link ? <TintedButton title="Share Link" size="inline" onPress={() => shareLink(call)} accessibilityHint="Sends the invitation from an app you choose" /> : null}
          {call.canManage ? (
            <>
              <SwitchRow title="Allow guests with the link" value={link.guestAccess} disabled={action.isPending} onValueChange={guestAccess => act({ type: "link", guestAccess, waitingRoom: call.waitingRoom }, guestAccess ? "Guests can join with the link" : "The link is off")} />
              <SwitchRow title="Guests wait until you let them in" value={link.waitingRoom} disabled={action.isPending || !call.guestAccess} onValueChange={waitingRoom => act({ type: "link", guestAccess: call.guestAccess, waitingRoom }, waitingRoom ? "Guests wait to be let in" : "Guests join straight away")} />
              {call.guestAccess ? (
                <CardRow title="Replace the link" tone="tint" onPress={() => ask("Replace the link?", "The current link stops working for everyone who has it. People already in the call stay.", [
                  { text: "Keep Link", style: "cancel" },
                  { text: "Replace Link", main: true, onPress: () => act({ type: "link", guestAccess: true, waitingRoom: call.waitingRoom, replace: true }, "New link ready") },
                ])} />
              ) : null}
            </>
          ) : null}
        </RichCard>
      ) : null}

      <RichCard title="People" symbol="people">
        {call.client ? <CardRow title={call.client.name} value={client?.kind === "CONTACT" ? "Contact" : "Lead"} onPress={openClient} /> : null}
        <CardRow title={call.host.name} value="Host" />
        {call.invitees.map(row => <CardRow key={row.membershipId} title={row.name} value={inviteeState(row, open)} />)}
        {guests.map(guest => <CardRow key={guest.id} title={guest.name} value="Guest" />)}
        {open && call.configured ? <TintedButton title="Invite Colleagues" size="inline" onPress={() => router.push({ pathname: "/video-call-invite", params: { callId: call.id } })} /> : null}
      </RichCard>

      {call.agenda ? <RichCard title="Agenda" symbol="doc"><Text variant="body" selectable>{call.agenda}</Text></RichCard> : null}
      {live || call.status === "ENDED" ? (
        <RichCard title="Notes" symbol="doc">
          {call.notes ? <Text variant="body" selectable>{call.notes}</Text> : <Text variant="subhead" color="secondaryLabel">No notes yet</Text>}
          {call.canManage ? <TintedButton title={call.notes ? "Edit Notes" : "Add Notes"} size="inline" onPress={() => router.push({ pathname: "/video-call-notes", params: { callId: call.id } })} /> : null}
        </RichCard>
      ) : null}
      <Text variant="footnote" color="secondaryLabel" style={styles.footnote}>Times are in Dubai. Calls are not recorded.</Text>
    </>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  sheet: { flex: 1, marginTop: -24, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, overflow: "hidden" },
  content: { paddingHorizontal: space.screen, paddingTop: 20, gap: 14 },
  footnote: { textAlign: "center", marginTop: 4 },
});
