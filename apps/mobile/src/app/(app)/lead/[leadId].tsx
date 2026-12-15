import { canChangeLeadStage } from "@estateos/shared/leads";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { ActivityIndicator, Alert, Linking, RefreshControl, ScrollView, StyleSheet, View } from "react-native";

import { ApiError } from "@/api/client";
import { useLeadConversation } from "@/api/inbox";
import { isLeadId, useAddLeadNote, useLead, useLeadInsights, useLeadPreview, useMoveLeadStage } from "@/api/leads";
import { ActionTile } from "@/components/ui/action-tile";
import { HeaderButton } from "@/components/ui/buttons";
import { GroupedSection } from "@/components/ui/grouped-section";
import { ListRow } from "@/components/ui/list-row";
import { useActiveCompany } from "@/features/company/active-company";
import { isUrgent, pipelineView, requirementRows, stageChoiceFor } from "@/features/leads/lead-detail-model";
import { ActivitySection, BestMatch, ContactSection, LeadHeader, PipelineSection, SuggestionCard } from "@/features/leads/lead-detail-sections";
import { callUrl, emailUrl, whatsAppUrl } from "@/lib/contact";
import { useColors } from "@/theme";
import { space } from "@/theme/tokens";

const open = (url: string | null) => (url ? () => { void Linking.openURL(url); } : null);
const reason = (error: unknown, fallback: string) => (error instanceof ApiError ? error.message : fallback);

/** 03 Lead detail (DESIGN_SPEC.md, section 4). Every change goes through the web's own endpoints. */
export default function LeadDetailScreen() {
  const colors = useColors();
  const { leadId = "" } = useLocalSearchParams<{ leadId: string }>();
  const { company } = useActiveCompany();
  const detail = useLead(company.id, leadId);
  const preview = useLeadPreview(company.id, leadId);
  const insights = useLeadInsights(company.id, leadId);
  const conversationId = useLeadConversation(company.id, leadId).data ?? null;
  const move = useMoveLeadStage(company.id, leadId);
  const addNote = useAddLeadNote(company.id, leadId);
  const [refreshing, setRefreshing] = useState(false);

  const data = detail.data;
  const choice = useMemo(() => (data ? stageChoiceFor(data) : null), [data]);
  const pipeline = useMemo(() => (choice ? pipelineView(choice) : null), [choice]);

  const editable = Boolean(data && !data.lead.archivedAt);
  const header = (
    <Stack.Screen options={{
      headerRight: editable ? () => <HeaderButton title="Edit" onPress={() => router.push({ pathname: "/lead-form", params: { leadId } })} /> : undefined,
    }} />
  );

  if (!isLeadId(leadId)) {
    return <Message title="This lead link is not valid." />;
  }
  if (!data) {
    return (
      <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ backgroundColor: colors.groupedBackground }} contentContainerStyle={styles.content}>
        {header}
        {preview ? <LeadHeader name={preview.name} stage={preview.stage} urgent={isUrgent(preview)} /> : null}
        {detail.isError ? (
          <GroupedSection footer={reason(detail.error, "This lead did not load.")}>
            <ListRow title="Try Again" titleColor="tint" accessory="none" onPress={() => { void detail.refetch(); }} />
          </GroupedSection>
        ) : (
          <View style={styles.loading} accessible accessibilityLabel="Loading lead"><ActivityIndicator color={colors.secondaryLabel} /></View>
        )}
      </ScrollView>
    );
  }

  const { lead } = data;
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
  const markLost = () => {
    if (!choice || !pipeline?.lost) return;
    const lost = pipeline.lost;
    Alert.alert(`Mark ${lead.name} as Lost?`, "The lead keeps its history. Only an administrator can reopen it on the web.", [
      { text: "Cancel", style: "cancel" },
      { text: "Mark as Lost", style: "destructive", onPress: () => move.mutate({ choice, option: lost }) },
    ]);
  };

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      keyboardDismissMode="interactive"
      keyboardShouldPersistTaps="handled"
      style={{ backgroundColor: colors.groupedBackground }}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.secondaryLabel} />}
    >
      {header}
      <LeadHeader name={lead.name} stage={lead.stage} urgent={isUrgent(lead)} />

      <View style={styles.tiles}>
        <ActionTile symbol="message" label="message" accessibilityLabel={`Message ${lead.name}`} disabled={!message} onPress={() => message?.()} />
        <ActionTile symbol="phone" label="call" accessibilityLabel={`Call ${lead.name}`} disabled={!call} onPress={() => call?.()} />
        <ActionTile symbol="envelope" label="mail" accessibilityLabel={`Email ${lead.name}`} disabled={!email} onPress={() => email?.()} />
        <ActionTile
          symbol="calendar"
          label="viewing"
          accessibilityLabel={`Schedule a viewing with ${lead.name}`}
          disabled={!editable}
          onPress={() => router.push({ pathname: "/lead-follow-up", params: { leadId, title: `Viewing with ${lead.name}` } })}
        />
      </View>

      <ContactSection lead={lead} onCall={call} onEmail={email} />

      {pipeline ? (
        <PipelineSection
          stage={lead.stage}
          pipeline={pipeline}
          moving={move.isPending}
          onAdvance={advance}
          onOpenStages={choice && canChangeLeadStage(choice) ? () => router.push({ pathname: "/lead-stage", params: { leadId } }) : null}
        />
      ) : null}

      <GroupedSection header="REQUIREMENTS">
        {requirementRows(lead).map(row => <ListRow key={row.label} title={row.label} value={row.value} />)}
        <ListRow
          title="Agent"
          value={lead.assignee?.name ?? "Unassigned"}
          onPress={data.canManageAssignments && editable ? () => router.push({ pathname: "/lead-assign", params: { leadId } }) : undefined}
        />
      </GroupedSection>

      {insights.data ? <SuggestionCard insights={insights.data} onDraft={message} /> : null}
      {insights.data?.match ? <BestMatch match={insights.data.match} /> : null}

      <ActivitySection
        lead={lead}
        timeline={data.timeline}
        canNote={editable}
        saving={addNote.isPending}
        onAddNote={(note, done) => addNote.mutate(note, {
          onSuccess: done,
          onError: error => Alert.alert("The note was not saved", reason(error, "Try again in a moment.")),
        })}
      />

      {editable ? (
        <GroupedSection>
          <ListRow title="Schedule Follow-up" titleColor="tint" accessory="none" onPress={() => router.push({ pathname: "/lead-follow-up", params: { leadId } })} />
          {pipeline?.lost ? <ListRow title="Mark as Lost" titleColor="destructive" accessory="none" disabled={move.isPending} onPress={markLost} /> : null}
        </GroupedSection>
      ) : null}
    </ScrollView>
  );
}

function Message({ title }: { title: string }) {
  const colors = useColors();
  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ backgroundColor: colors.groupedBackground }} contentContainerStyle={styles.content}>
      <GroupedSection><ListRow title={title} titleColor="secondaryLabel" /></GroupedSection>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.screen, gap: space.groupGap, paddingBottom: 40 },
  tiles: { flexDirection: "row", gap: 8 },
  loading: { paddingVertical: 48, alignItems: "center" },
});
