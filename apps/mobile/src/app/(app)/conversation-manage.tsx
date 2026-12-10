import { PRIORITIES, PRIORITY_LABELS, STATUS_LABELS } from "@estateos/shared/inbox";
import { formatLeadDate } from "@estateos/shared/leads";
import { MAX_NOTE_LENGTH, type MobileConversation } from "@estateos/shared/mobile";
import { minTouchTarget, radius, spacing } from "@estateos/shared/tokens";
import { router, useLocalSearchParams } from "expo-router";
import { useState, type ReactNode } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from "react-native";

import { useAddConversationNote, useAssignConversation, useConversation, useConversationState, useInboxAssignees, useLinkConversation } from "@/api/inbox";
import { Avatar } from "@/design/avatar";
import { Button } from "@/design/button";
import { FilterChip } from "@/design/chip";
import { Icon } from "@/design/icon";
import { ListRow, ListSection } from "@/design/list";
import { EmptyState } from "@/design/states";
import { Text } from "@/design/text";
import { TextField } from "@/design/text-field";
import { useTheme } from "@/design/theme";
import { useActiveCompany } from "@/features/company/active-company";

/**
 * A conversation's details: the customer it is linked to, status, priority, assignment and
 * internal notes, with the web's choices: any status the current one allows, any priority, and
 * assignment for owners, admins and managers (agents can take a conversation for themselves).
 */
export default function ConversationManageScreen() {
  const { conversationId = "" } = useLocalSearchParams<{ conversationId: string }>();
  const { company } = useActiveCompany();
  const conversation = useConversation(company.id, conversationId);
  if (!conversation.data) return <EmptyState icon="inbox" title="This conversation is unavailable" />;
  return <Manage data={conversation.data} />;
}

function Manage({ data }: { data: MobileConversation }) {
  const { colors } = useTheme();
  const { conversation, permissions } = data;
  const state = useConversationState(data.companyId, conversation.id);
  const assign = useAssignConversation(data.companyId, conversation.id);
  const assignees = useInboxAssignees(data.companyId, permissions.assignOthers);
  const busy = state.isPending || assign.isPending;
  const statuses = [conversation.status, ...permissions.statuses];
  const current = conversation.assignee?.id ?? null;

  const setState = (change: Partial<Pick<MobileConversation["conversation"], "status" | "priority">>) =>
    state.mutate({ data, change: { status: conversation.status, priority: conversation.priority, ...change } });

  return (
    <ScrollView contentContainerStyle={styles.content} accessibilityState={{ busy }} keyboardShouldPersistTaps="handled">
      <Text tone="muted">{conversation.title}</Text>

      <Customer data={data} />

      <Group title="Status">
        {statuses.map(status => (
          <FilterChip
            key={status}
            label={STATUS_LABELS[status]}
            selected={status === conversation.status}
            disabled={busy}
            onPress={() => { if (status !== conversation.status) setState({ status }); }}
          />
        ))}
      </Group>

      <Group title="Priority">
        {PRIORITIES.map(priority => (
          <FilterChip
            key={priority}
            label={PRIORITY_LABELS[priority]}
            selected={priority === conversation.priority}
            disabled={busy}
            onPress={() => { if (priority !== conversation.priority) setState({ priority }); }}
          />
        ))}
      </Group>

      <View style={styles.group}>
        <Text variant="footnote" weight="600" tone="muted">Assigned to</Text>
        {permissions.assignOthers ? (
          assignees.isPending ? <ActivityIndicator color={colors.primary} style={styles.spinner} /> : (
            <View style={[styles.list, { backgroundColor: colors.card, borderColor: colors.border }]} accessibilityRole="radiogroup">
              {[{ id: null, name: "Unassigned" }, ...(assignees.data ?? [])].map((member, index) => {
                const checked = member.id === current;
                return (
                  <Pressable
                    key={member.id ?? "unassigned"}
                    accessibilityRole="radio"
                    accessibilityState={{ checked, disabled: busy }}
                    accessibilityLabel={member.id === permissions.me ? `${member.name} (you)` : member.name}
                    disabled={busy}
                    onPress={() => { if (!checked) assign.mutate({ data, change: member.id }); }}
                    style={({ pressed }) => [styles.option, index > 0 ? { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth } : null, pressed ? { backgroundColor: colors.muted } : null]}
                  >
                    {member.id ? <Avatar name={member.name} size={32} /> : <View style={[styles.none, { backgroundColor: colors.muted }]}><Icon name="person" size={16} color={colors.mutedForeground} /></View>}
                    <Text style={styles.name} weight={checked ? "600" : "400"} numberOfLines={1}>{member.id === permissions.me ? `${member.name} (you)` : member.name}</Text>
                    {checked ? <Icon name="check" size={18} color={colors.primary} /> : null}
                  </Pressable>
                );
              })}
            </View>
          )
        ) : (
          <>
            <Text>{conversation.assignee?.name ?? "Unassigned"}</Text>
            {permissions.takeForSelf ? (
              <Button title="Assign to me" variant="secondary" loading={assign.isPending} disabled={busy} onPress={() => assign.mutate({ data, change: permissions.me })} />
            ) : (
              <Text variant="footnote" tone="muted">An owner, administrator or manager can reassign this conversation.</Text>
            )}
          </>
        )}
      </View>

      <Notes data={data} />
    </ScrollView>
  );
}

/** The lead this conversation is linked to, and the ways to link, change, unlink or create one (as in the web's link dialog). */
function Customer({ data }: { data: MobileConversation }) {
  const { conversation } = data;
  const link = useLinkConversation(data.companyId, conversation.id);
  const canCreate = !conversation.lead && (conversation.channel === "WHATSAPP" || conversation.channel === "EMAIL");
  const openLink = () => router.push({ pathname: "/conversation-link", params: { conversationId: conversation.id } });
  return (
    <ListSection
      title="Customer"
      footer={conversation.contact ? undefined : "Not linked to a customer. Link it to the lead once you have checked who this is; EstateOS never links by name alone."}
    >
      {conversation.lead ? (
        <ListRow
          title={conversation.lead.name}
          subtitle="Linked lead"
          icon="leads"
          onPress={() => { router.back(); router.navigate({ pathname: "/leads/[leadId]", params: { leadId: conversation.lead!.id } }); }}
          accessibilityHint="Opens the lead"
        />
      ) : conversation.contact ? <ListRow title={conversation.contact.name} subtitle="Linked contact" icon="person" /> : null}
      <ListRow title={conversation.lead || conversation.contact ? "Change the link" : "Link to a lead"} icon="search" onPress={openLink} />
      {canCreate ? (
        <ListRow
          title="Create a lead from this conversation"
          icon="plus"
          onPress={() => router.push({ pathname: "/lead-form", params: { fromConversationId: conversation.id } })}
          accessibilityHint="Opens a new lead, filled in from this conversation"
        />
      ) : null}
      {conversation.contact ? (
        <ListRow title="Unlink" icon="clear" tone="destructive" chevron={false} onPress={() => { if (!link.isPending) link.mutate({ data, leadId: null }); }} />
      ) : null}
    </ListSection>
  );
}

/** Internal notes: for the team only, never sent to the customer. */
function Notes({ data }: { data: MobileConversation }) {
  const { colors } = useTheme();
  const add = useAddConversationNote(data.companyId, data.conversation.id);
  const [note, setNote] = useState("");
  const body = note.trim();
  return (
    <View style={styles.group}>
      <Text variant="footnote" weight="600" tone="muted">Internal notes</Text>
      <TextField
        label="Add a note for the team"
        value={note}
        onChangeText={setNote}
        multiline
        maxLength={MAX_NOTE_LENGTH}
        textAlignVertical="top"
        style={styles.note}
        placeholder="Never sent to the customer"
        editable={!add.isPending}
        error={add.error ? "The note could not be added. Try again." : null}
      />
      <Button title="Add note" variant="secondary" block={false} loading={add.isPending} disabled={!body} onPress={() => add.mutate(body, { onSuccess: () => setNote("") })} />
      {data.notes.length ? data.notes.map(item => (
        <View key={item.id} style={[styles.noteCard, { backgroundColor: colors.muted }]} accessible accessibilityLabel={`Note by ${item.author ?? "a team member"}, ${formatLeadDate(item.createdAt, true)}: ${item.body}`}>
          <Text selectable>{item.body}</Text>
          <Text variant="caption" tone="muted">{[item.author ?? "Team member", formatLeadDate(item.createdAt, true)].join(" · ")}</Text>
        </View>
      )) : <Text variant="footnote" tone="muted">No notes yet.</Text>}
    </View>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.group}>
      <Text variant="footnote" weight="600" tone="muted">{title}</Text>
      <View style={styles.chips}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing[4], paddingBottom: spacing[10], gap: spacing[6] },
  group: { gap: spacing[2] },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing[2] },
  list: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, overflow: "hidden" },
  option: { flexDirection: "row", alignItems: "center", gap: spacing[3], minHeight: minTouchTarget + 10, paddingHorizontal: spacing[4] },
  none: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  name: { flex: 1 },
  spinner: { alignSelf: "flex-start" },
  note: { minHeight: 88 },
  noteCard: { borderRadius: radius.md, padding: spacing[3], gap: spacing[1] },
});
