import { canChangeLeadStage } from "@estateos/shared/leads";
import { awaitsResult, leadPropertyTitle, numberChoice, viewingsForCard, type ShortlistItem } from "@estateos/shared/mobile";
import { router, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { Linking, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useCallHistory } from "@/api/calls";
import { useLeadDeals } from "@/api/deals";
import { ApiError } from "@/api/client";
import { useLeadConversation } from "@/api/inbox";
import { isLeadId, useAddLeadNote, useAnalyzeLead, useLead, useLeadInsights, useLeadPreview, useMoveLeadStage, useViewingBrief } from "@/api/leads";
import { useLeadProperties, useSaveInterest } from "@/api/lead-properties";
import { useMeetings } from "@/api/meetings";
import { useSubjectVideoCalls } from "@/api/video-calls";
import { useActionSheet } from "@/components/ui/action-sheet";
import { GroupedSection } from "@/components/ui/grouped-section";
import { ListRow } from "@/components/ui/list-row";
import { LoadProblem } from "@/components/ui/load-problem";
import { NoInternet, OfflineNote, waitsForInternet } from "@/components/ui/offline";
import { DetailSkeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { writeAbout } from "@/features/ai-content/open";
import { CallsCard } from "@/features/calls/calls-card";
import { placeCall } from "@/features/calls/place-call";
import { useActiveCompany } from "@/features/company/active-company";
import { askAbout } from "@/features/copilot/ask-subject";
import { AiSummaryCard, ViewingBriefCard, type ActionTarget } from "@/features/leads/lead-ai-cards";
import { isUrgent, pipelineView, requirementRows, stageChoiceFor } from "@/features/leads/lead-detail-model";
import {
  ActivityCard, BestMatchCard, ContactCard, LeadActions, LeadBottomBar, LeadHero, PipelineCard, RequirementsCard, SuggestionCard,
} from "@/features/leads/lead-detail-rich";
import { openViewing, ShortlistCard, ViewingsCard } from "@/features/leads/lead-properties-cards";
import { useAvatarFlight } from "@/features/leads/lead-transition";
import { LeadDealsCard } from "@/features/deals/deal-cards";
import { MeetingsCard } from "@/features/meetings/meetings-card";
import { VideoCallsCard } from "@/features/video/video-calls-card";
import { useFinish } from "@/lib/action-done";
import { ask } from "@/lib/ask";
import { callUrl, emailUrl, whatsAppUrl } from "@/lib/contact";
import { addToCalendar, saveToContacts } from "@/lib/phone-cards";
import { groundStyle, useColors } from "@/theme";
import { radius, space } from "@/theme/tokens";

const open = (url: string | null) => (url ? () => { void Linking.openURL(url); } : null);
const reason = (error: unknown, fallback: string) => (error instanceof ApiError ? error.message : fallback);

/** 03 Lead detail in the rich look. Every change goes through the web's own endpoints. */
export default function LeadDetailScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { leadId = "" } = useLocalSearchParams<{ leadId: string }>();
  const { company } = useActiveCompany();
  const detail = useLead(company.id, leadId);
  const preview = useLeadPreview(company.id, leadId);
  const insights = useLeadInsights(company.id, leadId);
  const subject = useMemo(() => ({ kind: "LEAD" as const, id: leadId }), [leadId]);
  const calls = useCallHistory(company.id, subject, isLeadId(leadId));
  const meetings = useMeetings(company.id, "ALL", subject, isLeadId(leadId));
  const videoCalls = useSubjectVideoCalls(company.id, subject, isLeadId(leadId));
  const deals = useLeadDeals(company.id, leadId);
  const toast = useToast();
  const conversationId = useLeadConversation(company.id, leadId).data ?? null;
  const move = useMoveLeadStage(company.id, leadId);
  const finish = useFinish();
  const saveInterest = useSaveInterest(company.id, leadId);
  const addNote = useAddLeadNote(company.id, leadId);
  const analyze = useAnalyzeLead(company.id, leadId);
  const brief = useViewingBrief(company.id, leadId);
  const [now] = useState(() => new Date());
  const { show, sheet } = useActionSheet();
  const [refreshing, setRefreshing] = useState(false);

  const data = detail.data;
  const choice = useMemo(() => (data ? stageChoiceFor(data) : null), [data]);
  const pipeline = useMemo(() => (choice ? pipelineView(choice) : null), [choice]);

  // One tree from the first moment to the loaded lead, so the header (and the avatar arriving from
  // the card) stays put while the rest fills in under it.
  const flight = useAvatarFlight(leadId, preview?.name ?? data?.lead.name ?? "");
  const lead = data?.lead;
  const shown = lead ?? preview;
  const editable = Boolean(lead && !lead.archivedAt);
  // The shortlist and viewings; the server has neither for an archived lead.
  const properties = useLeadProperties(company.id, leadId, editable);
  const removeFromShortlist = (item: ShortlistItem) => {
    const from = properties.data;
    if (!from || saveInterest.isPending) return;
    ask(`Remove ${leadPropertyTitle(item.property)}?`, "It leaves this customer's shortlist. Its feedback and viewings are kept.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove", main: true, onPress: () => saveInterest.mutate({ propertyId: item.propertyId, status: "REMOVED", from }, {
          onSuccess: () => toast("Removed from the shortlist"),
          onError: error => toast(reason(error, "The property could not be removed. Try again."), "error"),
        }),
      },
    ]);
  };

  const refresh = async () => {
    setRefreshing(true);
    try { await Promise.all([detail.refetch(), insights.refetch(), calls.refetch(), meetings.refetch(), videoCalls.refetch(), deals.refetch(), ...(editable ? [properties.refetch()] : [])]); } finally { setRefreshing(false); }
  };
  // "More": Mark as Lost, chosen from the sheet, is the confirmation (as in iOS).
  const lost = choice && pipeline?.lost ? { choice, option: pipeline.lost } : null;
  const more = lead && editable
    ? () => show({
      title: lead.name,
      actions: [
        { label: "Write WhatsApp Message with AI", onPress: () => writeAbout("WHATSAPP_MESSAGE", "ENQUIRY_FOLLOW_UP", "lead", leadId) },
        { label: "Write Email with AI", onPress: () => writeAbout("EMAIL", "FOLLOW_UP", "lead", leadId) },
        ...(lost ? [{ label: "Mark as Lost", destructive: true, onPress: () => move.mutate(lost) }] : []),
      ],
    })
    : null;

  const body = () => {
    if (!isLeadId(leadId)) return <GroupedSection><ListRow title="This lead link is not valid." titleColor="secondaryLabel" /></GroupedSection>;
    if (!data || !lead) {
      return detail.isError ? (
        <LoadProblem record="lead" error={detail.error} onRetry={() => { void detail.refetch(); }} />
      ) : waitsForInternet(detail) ? <NoInternet onRetry={() => { void detail.refetch(); }} /> : <DetailSkeleton label="Loading lead" />;
    }
    const dial = (phone: string | null) => (callUrl(phone)
      ? () => placeCall({ subject: editable ? subject : null, name: lead.name, phone, doNotCall: numberChoice(calls.data, phone)?.doNotCall })
      : null);
    const call = dial(lead.phone);
    const email = open(emailUrl(lead.email));
    const message = conversationId
      ? () => router.push({ pathname: "/chat/[conversationId]", params: { conversationId } })
      : open(whatsAppUrl(lead.phone));
    const viewingFollowUp = () => router.push({ pathname: "/lead-follow-up", params: { leadId, title: `Viewing with ${lead.name}` } });
    const unrecorded = viewingsForCard(properties.data?.viewings ?? [], now).find(viewing => awaitsResult(viewing, now));
    // Each suggested action opens where the member does it; recording qualification is on the web
    // only, so that one is not tappable.
    const target: ActionTarget = type => {
      switch (type) {
        case "CALL": return call;
        case "EMAIL_DRAFT": return email;
        case "WHATSAPP_DRAFT": case "SHARE_PROPERTIES": case "CONFIRM_VIEWING": return message;
        case "SCHEDULE_FOLLOW_UP": return editable ? () => router.push({ pathname: "/lead-follow-up", params: { leadId } }) : null;
        case "SCHEDULE_VIEWING": return editable ? viewingFollowUp : null;
        case "RECORD_VIEWING_OUTCOME": return unrecorded ? () => openViewing(leadId, unrecorded.id) : null;
        case "UPDATE_REQUIREMENTS": return editable ? () => router.push({ pathname: "/lead-form", params: { leadId } }) : null;
        default: return null;
      }
    };
    const viewingId = insights.data?.viewing?.id;
    return (
      <>
        <LeadActions actions={[
          { symbol: "message", label: "message", accessibilityLabel: `Message ${lead.name}`, onPress: message },
          { symbol: "phone", label: "call", accessibilityLabel: `Call ${lead.name}`, onPress: call },
          { symbol: "envelope", label: "mail", accessibilityLabel: `Email ${lead.name}`, onPress: email },
          {
            symbol: "calendar", label: "viewing", accessibilityLabel: `Schedule a viewing with ${lead.name}`,
            onPress: editable ? viewingFollowUp : null,
          },
        ]} />

        {insights.data ? <SuggestionCard insights={insights.data} onDraft={message} /> : null}

        {insights.data ? (
          <>
            <ViewingBriefCard
              insights={insights.data}
              now={now}
              onCalendar={() => {
                const viewing = insights.data?.viewing;
                if (!viewing) return;
                addToCalendar({ id: viewing.id, title: `Viewing with ${lead.name}`, startsAt: viewing.scheduledAt, minutes: 60, notes: viewing.property, reminder: 60 })
                  .catch(() => toast("This phone could not open its calendar", "error"));
              }}
              request={{ busy: brief.isPending, error: brief.error ? reason(brief.error, "The brief could not be written. Try again.") : null, run: () => { if (viewingId) brief.mutate(viewingId); } }}
            />
            <AiSummaryCard
              insights={insights.data}
              target={target}
              request={{ busy: analyze.isPending, error: analyze.error ? reason(analyze.error, "The summary could not be written. Try again.") : null, run: () => analyze.mutate() }}
            />
          </>
        ) : null}

        <ContactCard
          lead={lead}
          onCall={call}
          onEmail={email}
          onSave={() => { saveToContacts(lead).catch(() => toast("This phone could not open its contacts", "error")); }}
        />

        <LeadDealsCard query={deals} leadId={leadId} />

        <CallsCard history={calls.data} subject={subject} phone={lead.phone} now={now} />

        <MeetingsCard list={meetings} subject={subject} name={lead.name} canSchedule={editable} now={now} />
        <VideoCallsCard list={videoCalls} subject={subject} name={lead.name} canStart={editable} now={now} />

        {choice && pipeline ? (
          <PipelineCard
            stage={lead.stage}
            pipeline={pipeline}
            moving={move.isPending}
            onAdvance={() => { const to = pipeline.next; if (to) move.mutate({ choice, option: to }, { onSuccess: () => finish(`Moved to ${to.name}`) }); }}
            onOpenStages={canChangeLeadStage(choice) ? () => router.push({ pathname: "/lead-stage", params: { leadId } }) : null}
          />
        ) : null}

        <RequirementsCard
          rows={requirementRows(lead)}
          agent={lead.assignee?.name ?? "Unassigned"}
          onAgent={data.canManageAssignments && editable ? () => router.push({ pathname: "/lead-assign", params: { leadId } }) : null}
        />

        {insights.data?.match ? <BestMatchCard match={insights.data.match} /> : null}

        {editable ? (
          <>
            <ShortlistCard query={properties} leadId={leadId} leadName={lead.name} onRemove={removeFromShortlist} show={show} />
            <ViewingsCard query={properties} leadId={leadId} now={now} />
          </>
        ) : null}

        <ActivityCard
          lead={lead}
          timeline={data.timeline}
          canNote={editable}
          saving={addNote.isPending}
          onAddNote={(note, done) => addNote.mutate(note, {
            onSuccess: done,
            onError: error => ask("The note was not saved", reason(error, "Try again in a moment.")),
          })}
        />
      </>
    );
  };

  return (
    <View style={[styles.fill, { backgroundColor: colors.groupedBackground }]}>
      <ScrollView
        keyboardDismissMode="interactive"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.page}
        refreshControl={<RefreshControl refreshing={refreshing && detail.fetchStatus !== "paused"} onRefresh={refresh} enabled={Boolean(data)} tintColor={colors.secondaryLabel} />}
      >
        <LeadHero
          name={shown?.name ?? "Lead"}
          stage={shown?.stage ?? (detail.isError ? "" : " ")}
          urgent={shown ? isUrgent(shown) : false}
          score={lead ? insights.data?.score ?? null : null}
          onEdit={editable ? () => router.push({ pathname: "/lead-form", params: { leadId } }) : null}
          onAsk={shown ? () => askAbout("lead", shown.name) : undefined}
          avatarRef={flight.avatarRef}
          avatarHidden={flight.flying}
        />
        <View style={[styles.sheet, styles.sheetPadding, groundStyle(colors), { paddingBottom: editable ? 100 + insets.bottom : 32 + insets.bottom }]}><OfflineNote query={detail} />{body()}</View>
      </ScrollView>
      {editable ? <LeadBottomBar onFollowUp={() => router.push({ pathname: "/lead-follow-up", params: { leadId } })} onMore={more} /> : null}
      {sheet}
      {flight.overlay}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  // The sheet reaches the end of the page, so its ground (Liquid Glass) never stops short.
  page: { flexGrow: 1 },
  sheet: { flexGrow: 1, marginTop: -28, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet },
  sheetPadding: { paddingHorizontal: space.screen, paddingTop: 20, gap: 14 },
});
