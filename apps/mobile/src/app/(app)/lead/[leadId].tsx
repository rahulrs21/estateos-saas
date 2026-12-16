import { canChangeLeadStage } from "@estateos/shared/leads";
import { router, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { ActivityIndicator, Alert, Linking, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ApiError } from "@/api/client";
import { useLeadConversation } from "@/api/inbox";
import { isLeadId, useAddLeadNote, useLead, useLeadInsights, useLeadPreview, useMoveLeadStage } from "@/api/leads";
import { useActionSheet } from "@/components/ui/action-sheet";
import { GroupedSection } from "@/components/ui/grouped-section";
import { ListRow } from "@/components/ui/list-row";
import { useActiveCompany } from "@/features/company/active-company";
import { isUrgent, pipelineView, requirementRows, stageChoiceFor } from "@/features/leads/lead-detail-model";
import {
  ActivityCard, BestMatchCard, ContactCard, LeadActions, LeadBottomBar, LeadHero, PipelineCard, RequirementsCard, SuggestionCard,
} from "@/features/leads/lead-detail-rich";
import { callUrl, emailUrl, whatsAppUrl } from "@/lib/contact";
import { useColors } from "@/theme";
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
  const conversationId = useLeadConversation(company.id, leadId).data ?? null;
  const move = useMoveLeadStage(company.id, leadId);
  const addNote = useAddLeadNote(company.id, leadId);
  const { show, sheet } = useActionSheet();
  const [refreshing, setRefreshing] = useState(false);

  const data = detail.data;
  const choice = useMemo(() => (data ? stageChoiceFor(data) : null), [data]);
  const pipeline = useMemo(() => (choice ? pipelineView(choice) : null), [choice]);

  if (!isLeadId(leadId) || !data) {
    return (
      <View style={[styles.fill, { backgroundColor: colors.groupedBackground }]}>
        <LeadHero name={preview?.name ?? "Lead"} stage={preview?.stage ?? " "} urgent={preview ? isUrgent(preview) : false} score={null} onEdit={null} />
        <View style={[styles.sheet, styles.sheetPadding, { backgroundColor: colors.groupedBackground }]}>
          {!isLeadId(leadId) ? (
            <GroupedSection><ListRow title="This lead link is not valid." titleColor="secondaryLabel" /></GroupedSection>
          ) : detail.isError ? (
            <GroupedSection footer={reason(detail.error, "This lead did not load.")}>
              <ListRow title="Try Again" titleColor="tint" accessory="none" onPress={() => { void detail.refetch(); }} />
            </GroupedSection>
          ) : <ActivityIndicator style={styles.loading} color={colors.secondaryLabel} accessibilityLabel="Loading lead" />}
        </View>
      </View>
    );
  }

  const { lead } = data;
  const editable = !lead.archivedAt;
  const call = open(callUrl(lead.phone));
  const email = open(emailUrl(lead.email));
  const whatsApp = open(whatsAppUrl(lead.phone));
  const message = conversationId
    ? () => router.push({ pathname: "/chat/[conversationId]", params: { conversationId } })
    : whatsApp;

  const refresh = async () => {
    setRefreshing(true);
    try { await Promise.all([detail.refetch(), insights.refetch()]); } finally { setRefreshing(false); }
  };
  const advance = () => {
    if (choice && pipeline?.next) move.mutate({ choice, option: pipeline.next });
  };
  // "More": Mark as Lost, chosen from the sheet, is the confirmation (as in iOS).
  const lost = choice && pipeline?.lost ? { choice, option: pipeline.lost } : null;
  const more = lost
    ? () => show({ title: lead.name, actions: [{ label: "Mark as Lost", destructive: true, onPress: () => move.mutate(lost) }] })
    : null;

  return (
    <View style={[styles.fill, { backgroundColor: colors.groupedBackground }]}>
      <ScrollView
        keyboardDismissMode="interactive"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: editable ? 100 + insets.bottom : 32 + insets.bottom }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.secondaryLabel} />}
      >
        <LeadHero
          name={lead.name}
          stage={lead.stage}
          urgent={isUrgent(lead)}
          score={insights.data?.score ?? null}
          onEdit={editable ? () => router.push({ pathname: "/lead-form", params: { leadId } }) : null}
        />
        <View style={[styles.sheet, styles.sheetPadding, { backgroundColor: colors.groupedBackground }]}>
          <LeadActions actions={[
            { symbol: "message", label: "message", accessibilityLabel: `Message ${lead.name}`, onPress: message },
            { symbol: "phone", label: "call", accessibilityLabel: `Call ${lead.name}`, onPress: call },
            { symbol: "envelope", label: "mail", accessibilityLabel: `Email ${lead.name}`, onPress: email },
            {
              symbol: "calendar", label: "viewing", accessibilityLabel: `Schedule a viewing with ${lead.name}`,
              onPress: editable ? () => router.push({ pathname: "/lead-follow-up", params: { leadId, title: `Viewing with ${lead.name}` } }) : null,
            },
          ]} />

          {insights.data ? <SuggestionCard insights={insights.data} onDraft={message} /> : null}

          <ContactCard lead={lead} onCall={call} onEmail={email} />

          {pipeline ? (
            <PipelineCard
              stage={lead.stage}
              pipeline={pipeline}
              moving={move.isPending}
              onAdvance={advance}
              onOpenStages={choice && canChangeLeadStage(choice) ? () => router.push({ pathname: "/lead-stage", params: { leadId } }) : null}
            />
          ) : null}

          <RequirementsCard
            rows={requirementRows(lead)}
            agent={lead.assignee?.name ?? "Unassigned"}
            onAgent={data.canManageAssignments && editable ? () => router.push({ pathname: "/lead-assign", params: { leadId } }) : null}
          />

          {insights.data?.match ? <BestMatchCard match={insights.data.match} /> : null}

          <ActivityCard
            lead={lead}
            timeline={data.timeline}
            canNote={editable}
            saving={addNote.isPending}
            onAddNote={(note, done) => addNote.mutate(note, {
              onSuccess: done,
              onError: error => Alert.alert("The note was not saved", reason(error, "Try again in a moment.")),
            })}
          />
        </View>
      </ScrollView>
      {editable ? <LeadBottomBar onFollowUp={() => router.push({ pathname: "/lead-follow-up", params: { leadId } })} onMore={more} /> : null}
      {sheet}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  sheet: { marginTop: -28, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet },
  sheetPadding: { paddingHorizontal: space.screen, paddingTop: 20, gap: 14 },
  loading: { marginTop: 32 },
});
