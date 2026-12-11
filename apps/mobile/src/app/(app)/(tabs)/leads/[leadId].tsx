import { canChangeLeadStage, canReassignLead, formatLeadDate, LEAD_CHANNEL_LABELS, leadStageChoice } from "@estateos/shared/leads";
import type { MobileLeadDetail, MobileLeadSummary } from "@estateos/shared/mobile";
import { radius, spacing } from "@estateos/shared/tokens";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useState, type ReactNode } from "react";
import { Linking, Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";

import { ApiError } from "@/api/client";
import { isLeadId, useCompleteFollowUp, useLead, useLeadPreview } from "@/api/leads";
import { Avatar } from "@/design/avatar";
import { GlassSurface } from "@/design/glass";
import { Aurora, Gradient } from "@/design/gradient";
import { Button } from "@/design/button";
import { Icon, type IconName } from "@/design/icon";
import { ListRow, ListSection } from "@/design/list";
import { Skeleton } from "@/design/skeleton";
import { EmptyState, ErrorState, OfflineBanner } from "@/design/states";
import { Text } from "@/design/text";
import { shape, useTheme } from "@/design/theme";
import { useToast } from "@/design/toast";
import { useActiveCompany } from "@/features/company/active-company";
import { FollowUpBadge, PriorityBadge, StagePill } from "@/features/leads/lead-badges";
import { FollowUpRow } from "@/features/leads/follow-up-row";
import { LeadTimeline } from "@/features/leads/lead-timeline";
import { callUrl, emailUrl, whatsAppUrl } from "@/lib/contact";
import { followUpState } from "@/lib/dates";

type Lead = MobileLeadDetail["lead"];

const TRANSACTION_LABELS = { BUY: "Buy", RENT: "Rent", INVEST: "Invest" } as const;
const LANGUAGE_LABELS: Record<string, string> = { en: "English", ar: "Arabic", ru: "Russian", hi: "Hindi", ur: "Urdu", fr: "French", zh: "Chinese", de: "German", fa: "Persian" };

export default function LeadScreen() {
  const { leadId = "" } = useLocalSearchParams<{ leadId: string }>();
  const { company } = useActiveCompany();
  const detail = useLead(company.id, leadId);
  const preview = useLeadPreview(company.id, leadId);
  const [refreshing, setRefreshing] = useState(false);
  const { colors, materials } = useTheme();

  if (!isLeadId(leadId) || (detail.error instanceof ApiError && (detail.error.status === 404 || detail.error.status === 400))) {
    return (
      <EmptyState
        icon="leads"
        title="This lead is unavailable"
        message="It may have been removed, or it is no longer shared with you."
        action={<Button title="Back to leads" variant="secondary" block={false} onPress={() => router.back()} />}
      />
    );
  }

  async function refresh() {
    setRefreshing(true);
    await detail.refetch();
    setRefreshing(false);
  }

  const data = detail.data;
  return (
    <ScrollView
      style={{ backgroundColor: materials.canvas }}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.primary} colors={[colors.primary]} />}
    >
      <Aurora colors={materials.aurora} height={300} />
      <Stack.Screen
        options={{
          title: "",
          // The bar takes the top colour of the light behind the header, so the two read as one.
          headerStyle: { backgroundColor: materials.aurora[0] },
          headerRight: data && !data.lead.archivedAt
            ? () => (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Edit lead"
                hitSlop={12}
                onPress={() => router.push({ pathname: "/lead-form", params: { leadId: data.lead.id } })}
              >
                <Text tone="primary" weight="700">Edit</Text>
              </Pressable>
            )
            : undefined,
        }}
      />
      <OfflineBanner />
      {data ? (
        <LeadBody data={data} />
      ) : (
        <>
          <LeadHeader lead={preview} />
          {detail.isError ? (
            <ErrorState message={detail.error instanceof ApiError ? detail.error.message : "This lead did not load."} onRetry={() => detail.refetch()} retrying={detail.isRefetching} />
          ) : (
            <View style={styles.loading}>
              <Skeleton height={64} rounded={radius.lg} />
              <Skeleton height={180} rounded={radius.lg} />
              <Skeleton height={140} rounded={radius.lg} />
            </View>
          )}
        </>
      )}
    </ScrollView>
  );
}

function LeadBody({ data }: { data: MobileLeadDetail }) {
  const { lead } = data;
  const choice = leadStageChoice(lead, data.pipelines);
  const stageEditable = canChangeLeadStage(choice);
  const requirements = rows([
    ["Looking to", lead.transactionType ? TRANSACTION_LABELS[lead.transactionType] : null],
    ["Property type", lead.propertyType],
    ["Location", lead.preferredLocation],
    ["Budget", lead.budget],
    ["Bedrooms", lead.bedrooms],
    ["Interest", lead.propertyInterest],
  ]);

  return (
    <>
      <LeadHeader lead={lead} stageEditable={stageEditable} />
      <QuickActions lead={lead} />
      {lead.archivedAt ? <Notice icon="warning" text={`Archived on ${formatLeadDate(lead.archivedAt)}. Its details and history stay available.`} /> : null}
      {!stageEditable && !lead.archivedAt ? <Notice icon="flag" text="This lead has reached its final stage. Its details and history stay available." /> : null}
      <NextFollowUp lead={lead} />

      {data.enquiry?.message ? (
        <ListSection title="Enquiry">
          <View style={styles.enquiry}>
            <Text selectable>{data.enquiry.message}</Text>
            <Text variant="caption" tone="muted">Received {formatLeadDate(data.enquiry.receivedAt, true)}</Text>
          </View>
        </ListSection>
      ) : null}

      <ListSection title="Requirements" footer={requirements.length ? undefined : "No requirements recorded yet."}>
        {requirements.length ? requirements.map(([label, value]) => <ListRow key={label} title={label} detail={value} />) : <ListRow title="Not provided" />}
      </ListSection>

      <ListSection title="Contact">
        <ListRow title="Phone" detail={lead.phone ?? "Not provided"} onPress={callUrl(lead.phone) ? () => openLink(callUrl(lead.phone)) : undefined} chevron={false} accessibilityHint="Calls this number" />
        {lead.alternatePhone ? <ListRow title="Other phone" detail={lead.alternatePhone} onPress={callUrl(lead.alternatePhone) ? () => openLink(callUrl(lead.alternatePhone)) : undefined} chevron={false} accessibilityHint="Calls this number" /> : null}
        <ListRow title="Email" detail={lead.email ?? "Not provided"} onPress={emailUrl(lead.email) ? () => openLink(emailUrl(lead.email)) : undefined} chevron={false} accessibilityHint="Writes an email" />
        {lead.nationality ? <ListRow title="Nationality" detail={lead.nationality} /> : null}
        {lead.preferredLanguage ? <ListRow title="Language" detail={LANGUAGE_LABELS[lead.preferredLanguage.toLowerCase()] ?? lead.preferredLanguage} /> : null}
      </ListSection>

      <ListSection title="Lead">
        <ListRow
          title="Assigned to"
          detail={lead.assignee?.name ?? "Unassigned"}
          onPress={canReassignLead({ canManageAssignments: data.canManageAssignments, archived: Boolean(lead.archivedAt) })
            ? () => router.push({ pathname: "/lead-assign", params: { leadId: lead.id } })
            : undefined}
          accessibilityHint="Changes who works on this lead"
        />
        <ListRow title="Source" detail={lead.channel ? LEAD_CHANNEL_LABELS[lead.channel] : lead.source ?? "Not recorded"} />
        {lead.campaign ? <ListRow title="Campaign" detail={lead.campaign} /> : null}
        {lead.branch ? <ListRow title="Branch" detail={lead.branch} /> : null}
        <ListRow title="Priority" detail={<PriorityBadge priority={lead.priority} always />} />
        <ListRow title="Created" detail={formatLeadDate(lead.createdAt, true)} />
      </ListSection>

      <FollowUps data={data} />

      <ListSection title="Activity" footer={data.hasMoreActivities ? "Showing the latest 25 entries. The full history is on the web." : undefined}>
        <View style={styles.timeline}>
          {data.timeline.length ? <LeadTimeline entries={data.timeline} /> : <Text tone="muted">No activity yet.</Text>}
        </View>
      </ListSection>
    </>
  );
}

function FollowUps({ data }: { data: MobileLeadDetail }) {
  const { lead } = data;
  const complete = useCompleteFollowUp(data.companyId, lead.id);
  const archived = Boolean(lead.archivedAt);
  if (archived && !data.followUps.length) return null;
  const more = data.followUpTotal - data.followUps.length;
  return (
    <ListSection title={data.followUpTotal ? `Follow-ups (${data.followUpTotal})` : "Follow-ups"} footer={more > 0 ? `${more} older follow-ups are on the web.` : undefined}>
      {data.followUps.map(followUp => (
        <FollowUpRow
          key={followUp.id}
          followUp={followUp}
          onComplete={archived ? undefined : () => complete.mutate(followUp.id)}
          completing={complete.isPending && complete.variables === followUp.id}
        />
      ))}
      {archived ? null : (
        <ListRow
          title="Schedule a follow-up"
          icon="calendar"
          onPress={() => router.push({ pathname: "/lead-follow-up", params: { leadId: lead.id } })}
          accessibilityHint="Opens the follow-up form"
        />
      )}
    </ListSection>
  );
}

function rows(entries: [string, string | null][]): [string, string][] {
  return entries.filter((entry): entry is [string, string] => Boolean(entry[1]));
}

function LeadHeader({ lead, stageEditable = false }: { lead: MobileLeadSummary | Lead | undefined; stageEditable?: boolean }) {
  const { colors, materials } = useTheme();
  if (!lead) {
    return (
      <View style={styles.header}>
        <Skeleton width={84} height={84} rounded={42} />
        <Skeleton width="55%" height={24} />
        <Skeleton width="35%" height={14} />
      </View>
    );
  }
  const pill = <StagePill status={lead.status} name={lead.stage} large />;
  return (
    <View style={styles.header}>
      <View style={[styles.avatarRing, { borderColor: materials.glassRim }]}>
        <Avatar name={lead.name} size={84} />
      </View>
      <Text variant="title1" weight="800" align="center" numberOfLines={2} accessibilityRole="header" selectable>{lead.name}</Text>
      {lead.interest ? <Text tone="muted" align="center" numberOfLines={1}>{lead.interest}</Text> : null}
      <View style={styles.headerBadges}>
        {stageEditable ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Stage: ${lead.stage}`}
            accessibilityHint="Changes the lead's stage"
            onPress={() => router.push({ pathname: "/lead-stage", params: { leadId: lead.id } })}
            style={({ pressed }) => [styles.stageButton, pressed ? styles.pressed : null]}
          >
            <GlassSurface radius={999} weight="strong" raised={false} style={styles.stageInner}>
              {pill}
              <Icon name="chevronDown" size={14} color={colors.mutedForeground} />
            </GlassSurface>
          </Pressable>
        ) : pill}
        <PriorityBadge priority={lead.priority} />
      </View>
    </View>
  );
}

function openLink(url: string | null, onFail?: () => void) {
  if (!url) return;
  Linking.openURL(url).catch(() => onFail?.());
}

function QuickActions({ lead }: { lead: Lead }) {
  const toast = useToast();
  const failed = () => toast("No app on this phone can open that.", "error");
  const call = callUrl(lead.phone);
  const whatsApp = whatsAppUrl(lead.phone);
  const email = emailUrl(lead.email);
  return (
    <GlassSurface weight="strong" style={styles.actions}>
      <QuickAction icon="phone" label="Call" disabled={!call} onPress={() => openLink(call, failed)} />
      <QuickAction icon="message" label="WhatsApp" disabled={!whatsApp} onPress={() => openLink(whatsApp, failed)} />
      <QuickAction icon="mail" label="Email" disabled={!email} onPress={() => openLink(email, failed)} />
      <QuickAction icon="note" label="Note" disabled={Boolean(lead.archivedAt)} onPress={() => router.push({ pathname: "/lead-note", params: { leadId: lead.id } })} />
    </GlassSurface>
  );
}

function QuickAction({ icon, label, onPress, disabled }: { icon: IconName; label: string; onPress: () => void; disabled: boolean }) {
  const { colors, materials } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.action, pressed ? styles.pressed : null, disabled ? styles.disabled : null]}
    >
      {disabled ? (
        <View style={[styles.actionIcon, { backgroundColor: colors.muted }]}><Icon name={icon} size={20} color={colors.mutedForeground} /></View>
      ) : (
        <Gradient colors={materials.brand} style={styles.actionIcon}><Icon name={icon} size={20} color={materials.brandText} /></Gradient>
      )}
      <Text variant="caption" weight="700" numberOfLines={1}>{label}</Text>
    </Pressable>
  );
}

function NextFollowUp({ lead }: { lead: Lead }) {
  const { tiles } = useTheme();
  const state = lead.archivedAt ? null : followUpState(lead.followUpAt);
  if (!state || !lead.followUpAt) return null;
  const tone = state === "overdue" ? tiles.rose : state === "today" ? tiles.amber : tiles.blue;
  return (
    <GlassSurface weight="strong" style={styles.followUp}>
      <View style={styles.followUpRow} accessible accessibilityLabel={`Next follow-up, ${formatLeadDate(lead.followUpAt, true)}. ${lead.followUpNote ?? ""}`}>
        <View style={[styles.followUpIcon, { backgroundColor: tone.bg }]}><Icon name="calendar" size={20} color={tone.fg} /></View>
        <View style={styles.followUpText}>
          <View style={styles.followUpHeading}>
            <Text variant="footnote" weight="700" tone="muted">Next follow-up</Text>
            <FollowUpBadge state={state} />
          </View>
          <Text variant="headline" weight="700">{formatLeadDate(lead.followUpAt, true)}</Text>
          {lead.followUpNote ? <Text variant="footnote" tone="muted">{lead.followUpNote}</Text> : null}
        </View>
      </View>
    </GlassSurface>
  );
}

function Notice({ icon, text }: { icon: IconName; text: string }): ReactNode {
  const { colors } = useTheme();
  return (
    <View style={[styles.notice, { backgroundColor: colors.muted }]} accessibilityRole="text">
      <Icon name={icon} size={16} color={colors.mutedForeground} />
      <Text variant="footnote" tone="muted" style={styles.noticeText}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: spacing[4], paddingTop: spacing[2], paddingBottom: spacing[12], gap: spacing[5] },
  loading: { gap: spacing[4] },
  header: { alignItems: "center", gap: spacing[2], paddingTop: spacing[2] },
  avatarRing: { borderRadius: 999, borderWidth: 3, padding: 2, marginBottom: spacing[1] },
  headerBadges: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", alignItems: "center", gap: spacing[2], marginTop: spacing[1] },
  stageButton: { borderRadius: radius.full },
  stageInner: { flexDirection: "row", alignItems: "center", gap: spacing[1], paddingStart: 3, paddingEnd: spacing[2] + 2, paddingVertical: 3, overflow: "hidden" },
  actions: { flexDirection: "row", paddingVertical: spacing[3], paddingHorizontal: spacing[2] },
  action: { flex: 1, alignItems: "center", gap: spacing[2], minHeight: 72, justifyContent: "center" },
  actionIcon: { width: 46, height: 46, borderRadius: 23, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  pressed: { opacity: 0.7 },
  disabled: { opacity: 0.45 },
  followUp: { padding: spacing[4] },
  followUpRow: { flexDirection: "row", gap: spacing[3], alignItems: "flex-start" },
  followUpIcon: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  followUpText: { flex: 1, gap: 2 },
  followUpHeading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  notice: { flexDirection: "row", gap: spacing[2], alignItems: "flex-start", padding: spacing[3], borderRadius: shape.control },
  noticeText: { flex: 1 },
  enquiry: { gap: spacing[2], padding: spacing[4] },
  timeline: { padding: spacing[4] },
});
