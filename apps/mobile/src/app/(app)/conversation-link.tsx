import type { MobileConversation, MobileLeadSummary } from "@estateos/shared/mobile";
import { minTouchTarget, radius, spacing, typography } from "@estateos/shared/tokens";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, StyleSheet, TextInput, View } from "react-native";

import { ApiError } from "@/api/client";
import { useConversation, useLinkConversation } from "@/api/inbox";
import { NO_LEAD_FILTERS, useLeadList } from "@/api/leads";
import { Avatar } from "@/design/avatar";
import { Icon } from "@/design/icon";
import { EmptyState, ErrorState } from "@/design/states";
import { Text } from "@/design/text";
import { useTheme } from "@/design/theme";
import { useActiveCompany } from "@/features/company/active-company";
import { StagePill } from "@/features/leads/lead-badges";

/**
 * Links a conversation to a lead the member can access, found by name, phone or email (the
 * leads list's own search). The member checks it is the same person; EstateOS never links by name alone.
 */
export default function ConversationLinkScreen() {
  const { conversationId = "" } = useLocalSearchParams<{ conversationId: string }>();
  const { company } = useActiveCompany();
  const conversation = useConversation(company.id, conversationId);
  if (!conversation.data) return <EmptyState icon="inbox" title="This conversation is unavailable" />;
  return <LinkSearch data={conversation.data} />;
}

function LinkSearch({ data }: { data: MobileConversation }) {
  const { colors } = useTheme();
  const { conversation } = data;
  const [text, setText] = useState(conversation.customerIdentity);
  const [search, setSearch] = useState(text);
  useEffect(() => {
    const timer = setTimeout(() => setSearch(text.trim()), 350);
    return () => clearTimeout(timer);
  }, [text]);
  const filters = useMemo(() => ({ ...NO_LEAD_FILTERS, search }), [search]);
  const leads = useLeadList(data.companyId, filters);
  const link = useLinkConversation(data.companyId, conversation.id);
  const rows = leads.data?.pages.flatMap(page => page.leads) ?? [];

  function choose(lead: MobileLeadSummary) {
    if (link.isPending) return;
    link.mutate({ data, leadId: lead.id }, { onSuccess: () => router.back() });
  }

  return (
    <View style={styles.fill}>
      <View style={styles.header}>
        <Text variant="footnote" tone="muted">Choose the lead this sender is, and check the number or email ({conversation.customerIdentity}).</Text>
        <View style={[styles.search, { backgroundColor: colors.muted }]}>
          <Icon name="search" size={18} color={colors.mutedForeground} />
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder="Name, phone or email"
            placeholderTextColor={colors.mutedForeground}
            accessibilityLabel="Search leads"
            autoCorrect={false}
            autoCapitalize="none"
            maxLength={120}
            style={[styles.input, { color: colors.foreground }]}
          />
          {text ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Clear search" hitSlop={10} onPress={() => setText("")}>
              <Icon name="clear" size={18} color={colors.mutedForeground} />
            </Pressable>
          ) : null}
        </View>
      </View>
      {leads.isPending ? <ActivityIndicator color={colors.primary} style={styles.spinner} /> : leads.isError ? (
        <ErrorState message={leads.error instanceof ApiError ? leads.error.message : "Leads could not be searched."} onRetry={() => leads.refetch()} retrying={leads.isRefetching} />
      ) : (
        <FlatList
          data={rows}
          keyExtractor={lead => lead.id}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={<EmptyState icon="search" title="No leads you can access" message="Try a name, another number or an email, or create a lead from this conversation." />}
          renderItem={({ item }) => {
            const current = item.id === conversation.lead?.id;
            return (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Link to ${item.name}, ${[item.phone, item.email].filter(Boolean).join(", ") || "no phone or email"}${current ? ", already linked" : ""}`}
                accessibilityState={{ disabled: current || link.isPending, busy: link.isPending && link.variables?.leadId === item.id }}
                disabled={current || link.isPending}
                onPress={() => choose(item)}
                style={({ pressed }) => [styles.row, { borderBottomColor: colors.border }, pressed ? { backgroundColor: colors.muted } : null]}
              >
                <Avatar name={item.name} size={36} />
                <View style={styles.text}>
                  <Text weight="600" numberOfLines={1}>{item.name}</Text>
                  <Text variant="footnote" tone="muted" numberOfLines={1}>{[item.phone, item.email].filter(Boolean).join(" · ") || "No phone or email"}</Text>
                </View>
                {link.isPending && link.variables?.leadId === item.id ? <ActivityIndicator color={colors.primary} />
                  : current ? <Text variant="caption" tone="muted">Linked</Text> : <StagePill status={item.status} name={item.stage} />}
              </Pressable>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  header: { padding: spacing[4], gap: spacing[3] },
  search: { flexDirection: "row", alignItems: "center", gap: spacing[2], paddingHorizontal: spacing[3], borderRadius: radius.lg, minHeight: 44 },
  input: { fontSize: typography.body.fontSize, flex: 1, paddingVertical: spacing[2] },
  spinner: { margin: spacing[6] },
  row: { flexDirection: "row", alignItems: "center", gap: spacing[3], minHeight: minTouchTarget + 16, paddingHorizontal: spacing[4], borderBottomWidth: StyleSheet.hairlineWidth },
  text: { flex: 1, minWidth: 0 },
});
