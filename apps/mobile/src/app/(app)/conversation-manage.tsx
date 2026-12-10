import { PRIORITIES, PRIORITY_LABELS, STATUS_LABELS } from "@estateos/shared/inbox";
import type { MobileConversation } from "@estateos/shared/mobile";
import { minTouchTarget, radius, spacing } from "@estateos/shared/tokens";
import { useLocalSearchParams } from "expo-router";
import type { ReactNode } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from "react-native";

import { useAssignConversation, useConversation, useConversationState, useInboxAssignees } from "@/api/inbox";
import { Avatar } from "@/design/avatar";
import { Button } from "@/design/button";
import { FilterChip } from "@/design/chip";
import { Icon } from "@/design/icon";
import { EmptyState } from "@/design/states";
import { Text } from "@/design/text";
import { useTheme } from "@/design/theme";
import { useActiveCompany } from "@/features/company/active-company";

/**
 * Status, priority and assignment of a conversation, with the web's choices: any status the
 * current one allows, any priority, and assignment for owners, admins and managers (agents can
 * take a conversation for themselves).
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
    <ScrollView contentContainerStyle={styles.content} accessibilityState={{ busy }}>
      <Text tone="muted">{conversation.title}</Text>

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
    </ScrollView>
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
});
