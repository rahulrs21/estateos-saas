import { router, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ApiError } from "@/api/client";
import { useBookViewing } from "@/api/inventory";
import { NO_LEAD_FILTERS, useLeadList } from "@/api/leads";
import { useActionSheet } from "@/components/ui/action-sheet";
import { Monogram } from "@/components/ui/avatar";
import { Glyph } from "@/components/ui/glyph";
import { GradientButton } from "@/components/ui/gradient-button";
import { GroupedSection } from "@/components/ui/grouped-section";
import { ListRow } from "@/components/ui/list-row";
import { PressScale } from "@/components/ui/press-scale";
import { Text } from "@/components/ui/text";
import { useToast } from "@/components/ui/toast";
import { useActiveCompany } from "@/features/company/active-company";
import { leadRowInitials, leadSubtitle } from "@/features/leads/leads-model";
import { defaultReminder, hourLabel, REMINDER_HOURS, reminderDateLabel, reminderDays, reminderIso } from "@/features/leads/new-lead-model";
import { ChipButton, FieldBox, FormCard, SheetHero } from "@/components/ui/rich-form";
import { useDebounced } from "@/lib/use-debounced";
import { useColors } from "@/theme";
import { radius, space } from "@/theme/tokens";

/**
 * Book Viewing from Property detail, in the rich look: pick the time and the lead, and the viewing is
 * booked through the web's own endpoint (POST /api/leads/[leadId]/viewings) with the member attending.
 */
export default function BookViewingSheet() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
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
    <KeyboardAvoidingView
      style={[styles.fill, { backgroundColor: colors.groupedBackground }]}
      behavior="padding"
      // On Android this sheet starts below the status bar, which the keyboard's position does not know.
      keyboardVerticalOffset={Platform.OS === "android" ? insets.top : 0}
    >
      <SheetHero title="Book Viewing" subtitle={title || "Pick the time and the lead."} onClose={() => router.back()} />
      <View style={[styles.sheet, { backgroundColor: colors.groupedBackground }]}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive">
          {message ? (
            <View style={[styles.message, { borderColor: colors.destructive }]}>
              <Glyph name="warning" size={16} color={colors.destructive} />
              <Text variant="footnote" color="destructive" accessibilityRole="alert" style={styles.fill}>{message}</Text>
            </View>
          ) : null}

          <FormCard symbol="calendar" title="When" footer="Dubai time. You are the attending agent; the customer's confirmation starts as pending.">
            <View style={styles.when}>
              <Text variant="body" style={styles.fill}>Viewing</Text>
              <ChipButton
                label={reminderDateLabel(when.day)}
                accessibilityLabel={`Viewing date, ${reminderDateLabel(when.day)}`}
                onPress={() => show({ title: "Viewing on", actions: reminderDays(now).map(day => ({ label: day.label, onPress: () => setWhen(current => ({ ...current, day: day.day })) })) })}
              />
              <ChipButton
                label={hourLabel(when.hour)}
                accessibilityLabel={`Viewing time, ${hourLabel(when.hour)}, Dubai time`}
                onPress={() => show({ title: "Viewing at (Dubai time)", actions: REMINDER_HOURS.map(option => ({ label: option.label, onPress: () => setWhen(current => ({ ...current, hour: option.hour })) })) })}
              />
            </View>
          </FormCard>

          <FormCard symbol="person" title="Lead">
            <FieldBox
              label="Search"
              accessibilityLabel="Search leads"
              placeholder="Name, phone or email"
              value={searchText}
              onChangeText={setSearchText}
              autoCorrect={false}
              returnKeyType="search"
              leading={<Glyph name="search" size={16} color={colors.secondaryLabel} />}
            />
            {leads.isPending ? (
              <ActivityIndicator style={styles.loading} color={colors.secondaryLabel} accessibilityLabel="Loading leads" />
            ) : leads.isError ? (
              <GroupedSection footer={leads.error instanceof ApiError ? leads.error.message : "The leads did not load."}>
                <ListRow title="Try Again" titleColor="tint" accessory="none" onPress={() => { void leads.refetch(); }} />
              </GroupedSection>
            ) : rows.length ? (
              <View style={styles.leads}>
                {rows.map(lead => {
                  const selected = lead.id === leadId;
                  const subtitle = leadSubtitle(lead);
                  return (
                    <PressScale
                      key={lead.id}
                      scaleTo={0.98}
                      accessibilityRole="button"
                      accessibilityLabel={`${lead.name}${selected ? ", selected" : ""}`}
                      accessibilityState={{ selected }}
                      onPress={() => setLeadId(lead.id)}
                      style={[styles.lead, { backgroundColor: selected ? colors.circleFill : colors.groupedBackground, borderColor: selected ? colors.tint : "transparent" }]}
                    >
                      <Monogram initials={leadRowInitials(lead.name)} size={40} tone="soft" />
                      <View style={styles.fill}>
                        <Text variant="subhead" weight="600" numberOfLines={1}>{lead.name}</Text>
                        {subtitle ? <Text variant="footnote" color="secondaryLabel" numberOfLines={1}>{subtitle}</Text> : null}
                      </View>
                      <View style={[styles.check, selected ? { backgroundColor: colors.tint, borderColor: colors.tint } : { borderColor: colors.separator }]}>
                        {selected ? <Glyph name="checkmark" size={12} color={colors.onTint} weight="bold" /> : null}
                      </View>
                    </PressScale>
                  );
                })}
              </View>
            ) : (
              <Text variant="subhead" color="secondaryLabel" style={styles.none}>{search ? "No matching leads" : "No leads yet"}</Text>
            )}
          </FormCard>
        </ScrollView>

        <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 12), backgroundColor: colors.groupedBackground }]}>
          <GradientButton title="Book Viewing" busyLabel="Booking" disabled={!leadId || !page} busy={book.isPending} onPress={submit} />
        </View>
      </View>
      {sheet}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  sheet: { flex: 1, marginTop: -24, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, overflow: "hidden" },
  content: { paddingHorizontal: space.screen, paddingTop: 20, paddingBottom: 24, gap: 14 },
  message: { flexDirection: "row", alignItems: "flex-start", gap: 8, borderWidth: 1, borderRadius: 16, borderCurve: "continuous", padding: 12 },
  when: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 8 },
  leads: { gap: 8 },
  lead: { flexDirection: "row", alignItems: "center", gap: 12, padding: 10, borderRadius: 16, borderCurve: "continuous", borderWidth: 1.5 },
  check: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, alignItems: "center", justifyContent: "center" },
  none: { paddingVertical: 8 },
  loading: { marginTop: 8 },
  bar: { paddingHorizontal: space.screen, paddingTop: 10 },
});
