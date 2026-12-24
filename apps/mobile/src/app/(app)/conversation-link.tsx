import type { MobileConversation, MobileLeadSummary } from "@estateos/shared/mobile";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";

import { ApiError } from "@/api/client";
import { useConversation, useLinkConversation } from "@/api/inbox";
import { NO_LEAD_FILTERS, useLeadList } from "@/api/leads";
import { Monogram } from "@/components/ui/avatar";
import { Glyph } from "@/components/ui/glyph";
import { PressScale } from "@/components/ui/press-scale";
import { ChipButton, FieldBox, FormCard } from "@/components/ui/rich-form";
import { RichSheet } from "@/components/ui/rich-sheet";
import { StageLabel } from "@/components/ui/stage-label";
import { Text } from "@/components/ui/text";
import { useActiveCompany } from "@/features/company/active-company";
import { leadRowInitials } from "@/features/leads/leads-model";
import { uniqueById } from "@/lib/unique";
import { useColors } from "@/theme";

const close = () => router.back();

/**
 * Links a conversation to a lead the member can access, found by name, phone or email (the
 * leads list's own search). The member checks it is the same person; EstateOS never links by name alone.
 */
export default function ConversationLinkScreen() {
  const { conversationId = "" } = useLocalSearchParams<{ conversationId: string }>();
  const { company } = useActiveCompany();
  const colors = useColors();
  const conversation = useConversation(company.id, conversationId);
  if (!conversation.data) {
    return (
      <RichSheet title="Link to a Lead" subtitle="Find the customer" onClose={close}>
        <View style={styles.state}>
          {conversation.isPending
            ? <ActivityIndicator color={colors.secondaryLabel} accessibilityLabel="Loading the conversation" />
            : <Text variant="subhead" color="secondaryLabel">This conversation is unavailable</Text>}
        </View>
      </RichSheet>
    );
  }
  return <LinkSearch data={conversation.data} />;
}

function LinkSearch({ data }: { data: MobileConversation }) {
  const colors = useColors();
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
  const rows = uniqueById(leads.data?.pages.flatMap(page => page.leads) ?? []);

  function choose(lead: MobileLeadSummary) {
    if (link.isPending) return;
    link.mutate({ data, leadId: lead.id }, { onSuccess: close });
  }

  return (
    <RichSheet title="Link to a Lead" subtitle={`Who is ${conversation.customerIdentity}?`} onClose={close}>
      <FormCard symbol="search" title="Find the lead" footer="Check the number or email matches before you link; EstateOS never links by name alone.">
        <FieldBox
          label="Search"
          accessibilityLabel="Search leads"
          value={text}
          onChangeText={setText}
          placeholder="Name, phone or email"
          autoCorrect={false}
          autoCapitalize="none"
          maxLength={120}
          returnKeyType="search"
          leading={<Glyph name="search" size={16} color={colors.secondaryLabel} />}
        />
      </FormCard>

      {leads.isPending ? (
        <ActivityIndicator color={colors.secondaryLabel} style={styles.spinner} accessibilityLabel="Searching leads" />
      ) : leads.isError ? (
        <FormCard symbol="warning" title="Leads could not be searched">
          <Text variant="subhead" color="secondaryLabel">{leads.error instanceof ApiError ? leads.error.message : "Check your connection and try again."}</Text>
          <View style={styles.row}><ChipButton label="Try Again" accessibilityLabel="Try again" onPress={() => { void leads.refetch(); }} /></View>
        </FormCard>
      ) : rows.length ? (
        <View style={styles.list}>
          {rows.map(item => {
            const current = item.id === conversation.lead?.id;
            const linking = link.isPending && link.variables?.leadId === item.id;
            return (
              <PressScale
                key={item.id}
                scaleTo={0.98}
                accessibilityRole="button"
                accessibilityLabel={`Link to ${item.name}, ${[item.phone, item.email].filter(Boolean).join(", ") || "no phone or email"}${current ? ", already linked" : ""}`}
                accessibilityState={{ disabled: current || link.isPending, busy: linking }}
                disabled={current || link.isPending}
                onPress={() => choose(item)}
                style={[styles.lead, { backgroundColor: colors.surface, borderColor: current ? colors.tint : "transparent" }]}
              >
                <Monogram initials={leadRowInitials(item.name)} size={40} tone="soft" />
                <View style={styles.text}>
                  <Text variant="headline" numberOfLines={1}>{item.name}</Text>
                  <Text variant="footnote" color="secondaryLabel" numberOfLines={1}>{[item.phone, item.email].filter(Boolean).join(" · ") || "No phone or email"}</Text>
                </View>
                {linking ? <ActivityIndicator color={colors.tint} />
                  : current ? <Text variant="footnote" weight="600" color="tint">Linked</Text>
                  : <StageLabel status={item.status} name={item.stage} />}
              </PressScale>
            );
          })}
        </View>
      ) : (
        <View style={styles.empty}>
          <Text variant="headline" color="secondaryLabel">No leads you can access</Text>
          <Text variant="subhead" color="secondaryLabel" style={styles.center}>Try a name, another number or an email, or create a lead from this conversation.</Text>
        </View>
      )}
    </RichSheet>
  );
}

const styles = StyleSheet.create({
  state: { minHeight: 200, alignItems: "center", justifyContent: "center" },
  spinner: { marginTop: 24 },
  row: { flexDirection: "row" },
  list: { gap: 10 },
  lead: { flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: 20, borderCurve: "continuous", borderWidth: 1.5 },
  text: { flex: 1, minWidth: 0, gap: 2 },
  empty: { alignItems: "center", gap: 6, paddingVertical: 32, paddingHorizontal: 16 },
  center: { textAlign: "center" },
});
