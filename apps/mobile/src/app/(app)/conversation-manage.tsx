import { PRIORITIES, PRIORITY_LABELS, STATUS_LABELS } from "@estateos/shared/inbox";
import { formatLeadDate } from "@estateos/shared/leads";
import { MAX_NOTE_LENGTH, type MobileConversation } from "@estateos/shared/mobile";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";

import { useAddConversationNote, useAssignConversation, useConversation, useConversationState, useInboxAssignees, useLinkConversation } from "@/api/inbox";
import { Monogram } from "@/components/ui/avatar";
import { Glyph } from "@/components/ui/glyph";
import { FilterPill } from "@/components/ui/pill";
import { CardRow, ChipButton, FieldBox, FormCard, SelectRow } from "@/components/ui/rich-form";
import { RichSheet } from "@/components/ui/rich-sheet";
import { Text } from "@/components/ui/text";
import { useActiveCompany } from "@/features/company/active-company";
import { leadRowInitials } from "@/features/leads/leads-model";
import { useColors } from "@/theme";

const close = () => router.back();

/**
 * A conversation's details: the customer it is linked to, status, priority, assignment and
 * internal notes, with the web's choices: any status the current one allows, any priority, and
 * assignment for owners, admins and managers (agents can take a conversation for themselves).
 */
export default function ConversationManageScreen() {
  const { conversationId = "" } = useLocalSearchParams<{ conversationId: string }>();
  const { company } = useActiveCompany();
  const colors = useColors();
  const conversation = useConversation(company.id, conversationId);
  if (!conversation.data) {
    return (
      <RichSheet title="Conversation" subtitle="Details, assignment and notes" onClose={close}>
        <View style={styles.state}>
          {conversation.isPending
            ? <ActivityIndicator color={colors.secondaryLabel} accessibilityLabel="Loading the conversation" />
            : <Text variant="subhead" color="secondaryLabel">This conversation is unavailable</Text>}
        </View>
      </RichSheet>
    );
  }
  return <Manage data={conversation.data} />;
}

function Manage({ data }: { data: MobileConversation }) {
  const colors = useColors();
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
    <RichSheet title="Conversation" subtitle={conversation.title} onClose={close}>
      <Customer data={data} />

      <FormCard symbol="flag" title="Status and priority">
        <Text variant="footnote" weight="600" color="secondaryLabel">Status</Text>
        <View style={styles.chips} accessibilityRole="radiogroup">
          {statuses.map(status => (
            <FilterPill
              key={status}
              choice
              label={STATUS_LABELS[status]}
              selected={status === conversation.status}
              disabled={busy}
              onPress={() => { if (status !== conversation.status) setState({ status }); }}
            />
          ))}
        </View>
        <Text variant="footnote" weight="600" color="secondaryLabel">Priority</Text>
        <View style={styles.chips} accessibilityRole="radiogroup">
          {PRIORITIES.map(priority => (
            <FilterPill
              key={priority}
              choice
              label={PRIORITY_LABELS[priority]}
              selected={priority === conversation.priority}
              disabled={busy}
              onPress={() => { if (priority !== conversation.priority) setState({ priority }); }}
            />
          ))}
        </View>
      </FormCard>

      <FormCard symbol="person" title="Assigned to" footer={permissions.assignOthers || permissions.takeForSelf ? undefined : "An owner, administrator or manager can reassign this conversation."}>
        {permissions.assignOthers ? (
          assignees.isPending ? <ActivityIndicator color={colors.secondaryLabel} style={styles.spinner} accessibilityLabel="Loading the team" /> : (
            <View style={styles.options} accessibilityRole="radiogroup">
              {[{ id: null, name: "Unassigned" }, ...(assignees.data ?? [])].map(member => {
                const name = member.id === permissions.me ? `${member.name} (you)` : member.name;
                return (
                  <SelectRow
                    key={member.id ?? "unassigned"}
                    title={name}
                    leading={member.id
                      ? <Monogram initials={leadRowInitials(member.name)} size={36} tone="soft" />
                      : <View style={[styles.none, { backgroundColor: colors.surface }]}><Glyph name="person" size={16} color={colors.secondaryLabel} /></View>}
                    selected={member.id === current}
                    disabled={busy}
                    onPress={() => { if (member.id !== current) assign.mutate({ data, change: member.id }); }}
                  />
                );
              })}
            </View>
          )
        ) : (
          <>
            <Text variant="body">{conversation.assignee?.name ?? "Unassigned"}</Text>
            {permissions.takeForSelf ? (
              <View style={styles.row}>
                <ChipButton label={assign.isPending ? "Assigning…" : "Assign to Me"} accessibilityLabel="Assign to me" disabled={busy} onPress={() => assign.mutate({ data, change: permissions.me })} />
              </View>
            ) : null}
          </>
        )}
      </FormCard>

      <Notes data={data} />
    </RichSheet>
  );
}

/** The lead this conversation is linked to, and the ways to link, change, unlink or create one (as in the web's link dialog). */
function Customer({ data }: { data: MobileConversation }) {
  const { conversation } = data;
  const link = useLinkConversation(data.companyId, conversation.id);
  const canCreate = !conversation.lead && (conversation.channel === "WHATSAPP" || conversation.channel === "EMAIL");
  const openLink = () => router.push({ pathname: "/conversation-link", params: { conversationId: conversation.id } });
  return (
    <FormCard
      symbol="person"
      title="Customer"
      footer={conversation.contact ? undefined : "Not linked to a customer. Link it to the lead once you have checked who this is; EstateOS never links by name alone."}
    >
      {conversation.lead ? (
        <CardRow
          title={conversation.lead.name}
          value="Linked lead"
          symbol="people"
          onPress={() => { router.back(); router.navigate({ pathname: "/lead/[leadId]", params: { leadId: conversation.lead!.id } }); }}
          accessibilityHint="Opens the lead"
        />
      ) : conversation.contact ? <CardRow title={conversation.contact.name} value="Linked contact" symbol="person" /> : null}
      <CardRow title={conversation.lead || conversation.contact ? "Change the Link" : "Link to a Lead"} symbol="search" tone="tint" onPress={openLink} />
      {canCreate ? (
        <CardRow
          title="Create a Lead"
          symbol="personAdd"
          tone="tint"
          onPress={() => router.push({ pathname: "/new-lead", params: { fromConversationId: conversation.id } })}
          accessibilityHint="Opens a new lead, filled in from this conversation"
        />
      ) : null}
      {conversation.contact ? (
        <CardRow title="Unlink" symbol="clear" tone="destructive" onPress={() => { if (!link.isPending) link.mutate({ data, leadId: null }); }} />
      ) : null}
    </FormCard>
  );
}

/** Internal notes: for the team only, never sent to the customer. */
function Notes({ data }: { data: MobileConversation }) {
  const colors = useColors();
  const add = useAddConversationNote(data.companyId, data.conversation.id);
  const [note, setNote] = useState("");
  const body = note.trim();
  return (
    <FormCard symbol="doc" title="Internal notes" footer="For the team only; never sent to the customer.">
      <FieldBox
        label="Add a note for the team"
        value={note}
        onChangeText={setNote}
        multiline
        maxLength={MAX_NOTE_LENGTH}
        placeholder="Never sent to the customer"
        editable={!add.isPending}
        error={add.error ? "The note could not be added. Try again." : null}
      />
      <View style={styles.row}>
        <ChipButton label={add.isPending ? "Adding…" : "Add Note"} accessibilityLabel="Add note" disabled={!body || add.isPending} onPress={() => add.mutate(body, { onSuccess: () => setNote("") })} />
      </View>
      {data.notes.length ? data.notes.map(item => (
        <View key={item.id} style={[styles.noteCard, { backgroundColor: colors.groupedBackground }]} accessible accessibilityLabel={`Note by ${item.author ?? "a team member"}, ${formatLeadDate(item.createdAt, true)}: ${item.body}`}>
          <Text variant="body" selectable>{item.body}</Text>
          <Text variant="caption" color="secondaryLabel">{[item.author ?? "Team member", formatLeadDate(item.createdAt, true)].join(" · ")}</Text>
        </View>
      )) : <Text variant="footnote" color="secondaryLabel">No notes yet.</Text>}
    </FormCard>
  );
}

const styles = StyleSheet.create({
  state: { minHeight: 200, alignItems: "center", justifyContent: "center" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  options: { gap: 8 },
  none: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  spinner: { alignSelf: "flex-start" },
  row: { flexDirection: "row" },
  noteCard: { borderRadius: 14, borderCurve: "continuous", padding: 12, gap: 4 },
});
