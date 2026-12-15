import { router, Stack, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, View } from "react-native";

import { ApiError } from "@/api/client";
import { useBookViewing } from "@/api/inventory";
import { NO_LEAD_FILTERS, useLeadList } from "@/api/leads";
import { useActionSheet } from "@/components/ui/action-sheet";
import { Monogram } from "@/components/ui/avatar";
import { HeaderButton } from "@/components/ui/buttons";
import { PickerPill } from "@/components/ui/field-row";
import { Glyph } from "@/components/ui/glyph";
import { GroupedSection } from "@/components/ui/grouped-section";
import { ListRow } from "@/components/ui/list-row";
import { SearchField } from "@/components/ui/search-field";
import { Text } from "@/components/ui/text";
import { useToast } from "@/design/toast";
import { useActiveCompany } from "@/features/company/active-company";
import { leadRowInitials, leadSubtitle } from "@/features/leads/leads-model";
import { defaultReminder, hourLabel, REMINDER_HOURS, reminderDateLabel, reminderDays, reminderIso } from "@/features/leads/new-lead-model";
import { useDebounced } from "@/lib/use-debounced";
import { useColors } from "@/theme";
import { separatorInset, space } from "@/theme/tokens";

/**
 * Book Viewing from Property detail: pick the lead and the time, and the viewing is booked through
 * the web's own endpoint (POST /api/leads/[leadId]/viewings) with the member attending.
 */
export default function BookViewingSheet() {
  const colors = useColors();
  const toast = useToast();
  const { company } = useActiveCompany();
  const { propertyId = "", title = "" } = useLocalSearchParams<{ propertyId: string; title?: string }>();
  const { show, sheet } = useActionSheet();
  const [searchText, setSearchText] = useState("");
  const search = useDebounced(searchText.trim());
  const leads = useLeadList(company.id, useMemo(() => ({ ...NO_LEAD_FILTERS, search }), [search]));
  const book = useBookViewing(company.id);
  const [now] = useState(() => new Date());
  const [when, setWhen] = useState(() => defaultReminder(now));
  const [leadId, setLeadId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const page = leads.data?.pages[0];
  const rows = (page?.leads ?? []).filter(lead => !lead.archived).slice(0, 10);
  const chosen = rows.find(lead => lead.id === leadId) ?? null;

  const submit = () => {
    if (!leadId || !page || book.isPending) return;
    setMessage(null);
    book.mutate(
      { leadId, propertyId, scheduledAt: reminderIso(when.day, when.hour), assignedMembershipId: page.membershipId, notes: null },
      {
        onSuccess: () => {
          toast(`Viewing booked${chosen ? ` with ${chosen.name}` : ""}`);
          router.back();
        },
        onError: error => setMessage(error instanceof ApiError ? error.message : "The viewing could not be booked. Try again."),
      },
    );
  };

  return (
    <View style={[styles.fill, { backgroundColor: colors.groupedBackground }]}>
      <Stack.Screen options={{
        headerRight: () => (book.isPending
          ? <ActivityIndicator color={colors.secondaryLabel} accessibilityLabel="Booking" />
          : <HeaderButton title="Book" bold disabled={!leadId || !page} onPress={submit} />),
      }} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive">
        {message ? <Text variant="footnote" color="destructive" accessibilityRole="alert" style={styles.inset}>{message}</Text> : null}
        {title ? <Text variant="headline" style={styles.inset}>{title}</Text> : null}

        <GroupedSection header="WHEN" footer="Dubai time. You are the attending agent; the customer's confirmation starts as pending.">
          <View style={styles.when}>
            <Text variant="body" style={styles.fill}>Viewing</Text>
            <PickerPill
              label={reminderDateLabel(when.day)}
              accessibilityLabel={`Viewing date, ${reminderDateLabel(when.day)}`}
              onPress={() => show({ title: "Viewing on", actions: reminderDays(now).map(day => ({ label: day.label, onPress: () => setWhen(current => ({ ...current, day: day.day })) })) })}
            />
            <PickerPill
              label={hourLabel(when.hour)}
              accessibilityLabel={`Viewing time, ${hourLabel(when.hour)}, Dubai time`}
              onPress={() => show({ title: "Viewing at (Dubai time)", actions: REMINDER_HOURS.map(option => ({ label: option.label, onPress: () => setWhen(current => ({ ...current, hour: option.hour })) })) })}
            />
          </View>
        </GroupedSection>

        <View style={styles.section}>
          <Text variant="sectionHeader" color="secondaryLabel" accessibilityRole="header" style={styles.inset}>LEAD</Text>
          <SearchField value={searchText} onChangeText={setSearchText} placeholder="Search leads" accessibilityLabel="Search leads" />
          {leads.isPending ? (
            <ActivityIndicator style={styles.loading} color={colors.secondaryLabel} accessibilityLabel="Loading leads" />
          ) : leads.isError ? (
            <GroupedSection footer={leads.error instanceof ApiError ? leads.error.message : "The leads did not load."}>
              <ListRow title="Try Again" titleColor="tint" accessory="none" onPress={() => { void leads.refetch(); }} />
            </GroupedSection>
          ) : rows.length ? (
            <GroupedSection separatorInset={separatorInset.avatar}>
              {rows.map(lead => {
                const selected = lead.id === leadId;
                return (
                  <ListRow
                    key={lead.id}
                    leading={<Monogram initials={leadRowInitials(lead.name)} />}
                    title={lead.name}
                    titleWeight="600"
                    subtitle={leadSubtitle(lead)}
                    paddingVertical={10}
                    accessory="none"
                    trailing={selected ? <Glyph name="checkmark" size={17} color={colors.tint} weight="semibold" /> : undefined}
                    accessibilityLabel={`${lead.name}${selected ? ", selected" : ""}`}
                    onPress={() => setLeadId(lead.id)}
                  />
                );
              })}
            </GroupedSection>
          ) : (
            <GroupedSection><ListRow title={search ? "No matching leads" : "No leads yet"} titleColor="secondaryLabel" /></GroupedSection>
          )}
        </View>
      </ScrollView>
      {sheet}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { padding: space.screen, gap: 22, paddingBottom: 40 },
  inset: { marginHorizontal: space.rowHorizontal },
  when: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 16, paddingVertical: 6 },
  section: { gap: 8 },
  loading: { marginTop: 16 },
});
