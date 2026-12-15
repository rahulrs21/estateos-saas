import { leadFormRequest, type MobileLeadForm } from "@estateos/shared/mobile";
import { router, Stack, useLocalSearchParams, usePreventRemove } from "expo-router";
import { useMemo, useRef, useState, type ComponentRef } from "react";
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";

import { ApiError } from "@/api/client";
import { useLeadForm, useSaveLead } from "@/api/leads";
import { useActionSheet } from "@/components/ui/action-sheet";
import { HeaderButton } from "@/components/ui/buttons";
import { InlineFieldRow, PickerPill, TextFieldRow } from "@/components/ui/field-row";
import { Glyph } from "@/components/ui/glyph";
import { GroupedSection } from "@/components/ui/grouped-section";
import { ListRow } from "@/components/ui/list-row";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Text } from "@/components/ui/text";
import { useToast } from "@/design/toast";
import { useActiveCompany } from "@/features/company/active-company";
import {
  budgetRanges, COUNTRY_CODES, defaultReminder, hourLabel, newLeadValues, PROPERTY_TYPES, REMINDER_HOURS, reminderDateLabel, reminderDays, splitName, type NewLeadState,
} from "@/features/leads/new-lead-model";
import { useColors } from "@/theme";
import { space } from "@/theme/tokens";

const TRANSACTIONS = ["Buy", "Rent"] as const;

/**
 * 08 New Lead (DESIGN_SPEC.md, section 4): a form sheet that creates a lead through the web's own
 * endpoint and rules (leadFormRequest), then opens it. `?fromConversationId=` prefills it from an
 * inbox conversation and links the two.
 */
export default function NewLeadScreen() {
  const colors = useColors();
  const { company } = useActiveCompany();
  const { fromConversationId } = useLocalSearchParams<{ fromConversationId?: string }>();
  const form = useLeadForm(company.id, undefined, fromConversationId || undefined);

  if (!form.data) {
    return (
      <View style={[styles.fill, styles.padded, { backgroundColor: colors.groupedBackground }]}>
        {form.isError ? (
          <GroupedSection footer={form.error instanceof ApiError ? form.error.message : "The form did not load."}>
            <ListRow title="Try Again" titleColor="tint" accessory="none" onPress={() => { void form.refetch(); }} />
          </GroupedSection>
        ) : <ActivityIndicator style={styles.loading} color={colors.secondaryLabel} accessibilityLabel="Loading" />}
      </View>
    );
  }
  return <NewLeadForm form={form.data} />;
}

function NewLeadForm({ form }: { form: MobileLeadForm }) {
  const colors = useColors();
  const toast = useToast();
  const save = useSaveLead(form.companyId);
  const { show, sheet } = useActionSheet();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const [now] = useState(() => new Date());
  const initial = useMemo<NewLeadState>(() => {
    const name = splitName(form.fromConversation?.customerName);
    const fromWhatsApp = form.fromConversation?.channel === "WHATSAPP" ? form.fromConversation.customerIdentity : "";
    return {
      first: name.first, last: name.last, code: "+971", mobile: fromWhatsApp,
      email: form.fromConversation?.channel === "EMAIL" ? form.fromConversation.customerIdentity : "",
      transaction: "BUY", propertyType: "", budget: null, area: "", assignee: "", followUp: true, remind: defaultReminder(now),
    };
  }, [form, now]);
  const [state, setState] = useState<NewLeadState>(initial);
  const [message, setMessage] = useState<string | null>(null);
  const [invalid, setInvalid] = useState<Set<string>>(new Set());
  const set = <K extends keyof NewLeadState>(field: K, value: NewLeadState[K]) => setState(current => ({ ...current, [field]: value }));

  const dirty = JSON.stringify(state) !== JSON.stringify(initial);
  const allowLeave = usePreventRemove(dirty && !save.isSuccess, ({ repeat }) => {
    Alert.alert("Discard this lead?", "What you entered will not be saved.", [
      { text: "Keep Editing", style: "cancel" },
      { text: "Discard", style: "destructive", onPress: repeat },
    ]);
  });

  const add = () => {
    if (save.isPending) return;
    setMessage(null);
    const request = leadFormRequest(newLeadValues(form, state), form);
    if (!request.ok) {
      setInvalid(new Set(Object.keys(request.fieldErrors)));
      setMessage([request.message, ...Object.values(request.fieldErrors)].filter((text, index, all) => text && all.indexOf(text) === index).join(" "));
      scroll.current?.scrollTo({ y: 0, animated: true });
      return;
    }
    setInvalid(new Set());
    save.mutate(request, {
      onSuccess: saved => {
        allowLeave();
        toast(saved.notice ? `Lead added. ${saved.notice}` : saved.linkedConversation ? "Lead added and linked to the conversation" : "Lead added");
        router.back();
        // From a conversation the member stays in the inbox; otherwise the new lead opens.
        if (saved.leadId && !form.fromConversation) router.push({ pathname: "/lead/[leadId]", params: { leadId: saved.leadId } });
      },
      onError: error => {
        setMessage(error instanceof ApiError ? error.message : "The lead could not be added. Try again.");
        scroll.current?.scrollTo({ y: 0, animated: true });
      },
    });
  };

  const assignee = form.assignees.find(member => member.id === state.assignee);
  const days = reminderDays(now);

  return (
    <KeyboardAvoidingView style={[styles.fill, { backgroundColor: colors.groupedBackground }]} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Stack.Screen options={{
        headerRight: () => (
          save.isPending
            ? <ActivityIndicator color={colors.secondaryLabel} accessibilityLabel="Adding" />
            : <HeaderButton title="Add" bold disabled={!state.first.trim()} onPress={add} />
        ),
      }} />
      <ScrollView ref={scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive">
        {message ? <Text variant="footnote" color="destructive" accessibilityRole="alert" style={styles.message}>{message}</Text> : null}

        <GroupedSection>
          <TextFieldRow placeholder="First name" accessibilityLabel="First name" value={state.first} onChangeText={value => set("first", value)}
            autoCapitalize="words" textContentType="givenName" autoComplete="name-given" returnKeyType="next" invalid={invalid.has("fullName")} autoFocus={!form.fromConversation} />
          <TextFieldRow placeholder="Last name" accessibilityLabel="Last name" value={state.last} onChangeText={value => set("last", value)}
            autoCapitalize="words" textContentType="familyName" autoComplete="name-family" returnKeyType="next" />
          <TextFieldRow
            placeholder="Mobile"
            accessibilityLabel="Mobile number"
            value={state.mobile}
            onChangeText={value => set("mobile", value)}
            keyboardType="phone-pad"
            textContentType="telephoneNumber"
            autoComplete="tel"
            invalid={invalid.has("phone")}
            leading={(
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Country code ${state.code}`}
                hitSlop={8}
                onPress={() => show({ title: "Country code", actions: COUNTRY_CODES.map(option => ({ label: option.label, onPress: () => set("code", option.code) })) })}
                style={styles.code}
              >
                <Text variant="body" color="tint">{state.code}</Text>
                <Glyph name="chevronDown" size={10} color={colors.tint} weight="bold" />
              </Pressable>
            )}
          />
          <TextFieldRow placeholder="Email" accessibilityLabel="Email" value={state.email} onChangeText={value => set("email", value)}
            keyboardType="email-address" autoCapitalize="none" autoCorrect={false} textContentType="emailAddress" autoComplete="email" invalid={invalid.has("email")} />
        </GroupedSection>

        <GroupedSection header="REQUIREMENTS">
          <View style={styles.segmented}>
            <SegmentedControl
              compact
              values={TRANSACTIONS}
              selectedIndex={state.transaction === "BUY" ? 0 : 1}
              accessibilityLabel="Transaction"
              // Rent and sale budgets differ, so a budget chosen for the other one is cleared.
              onChange={index => setState(current => ({ ...current, transaction: index === 0 ? "BUY" : "RENT", budget: null }))}
            />
          </View>
          <ListRow
            title="Property type"
            value={state.propertyType || "Any"}
            accessory="popup"
            onPress={() => show({ title: "Property type", actions: [{ label: "Any", onPress: () => set("propertyType", "") }, ...PROPERTY_TYPES.map(type => ({ label: type, onPress: () => set("propertyType", type) }))] })}
          />
          <ListRow
            title="Budget"
            value={state.budget?.label ?? "Any"}
            onPress={() => show({
              title: state.transaction === "RENT" ? "Yearly rent" : "Budget",
              actions: [{ label: "Any", onPress: () => set("budget", null) }, ...budgetRanges(state.transaction).map(range => ({ label: range.label, onPress: () => set("budget", range) }))],
            })}
          />
          <InlineFieldRow label="Area" placeholder="Any" value={state.area} onChangeText={value => set("area", value)} autoCapitalize="words" returnKeyType="done" />
        </GroupedSection>

        <GroupedSection footer="The lead lands in Leads as New. EstateOS AI scores it once the details are in.">
          {form.canManageAssignments ? (
            <ListRow
              title="Assign to"
              value={assignee?.name ?? "Unassigned"}
              accessory="popup"
              onPress={() => show({
                title: "Assign to",
                actions: [{ label: "Unassigned", onPress: () => set("assignee", "") }, ...form.assignees.map(member => ({ label: member.name, onPress: () => set("assignee", member.id) }))],
              })}
            />
          ) : <ListRow title="Assign to" value="Me" />}
          <ListRow title="Schedule follow-up" toggle={{ value: state.followUp, onValueChange: value => set("followUp", value) }} />
          {state.followUp ? (
            <View style={styles.remind}>
              <Text variant="body" style={styles.fill}>Remind me</Text>
              <PickerPill
                label={reminderDateLabel(state.remind.day)}
                accessibilityLabel={`Reminder date, ${reminderDateLabel(state.remind.day)}`}
                onPress={() => show({ title: "Remind me on", actions: days.map(day => ({ label: day.label, onPress: () => set("remind", { ...state.remind, day: day.day }) })) })}
              />
              <PickerPill
                label={hourLabel(state.remind.hour)}
                accessibilityLabel={`Reminder time, ${hourLabel(state.remind.hour)}, Dubai time`}
                onPress={() => show({ title: "Remind me at (Dubai time)", actions: REMINDER_HOURS.map(option => ({ label: option.label, onPress: () => set("remind", { ...state.remind, hour: option.hour }) })) })}
              />
            </View>
          ) : null}
        </GroupedSection>
      </ScrollView>
      {sheet}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  padded: { padding: space.screen },
  loading: { marginTop: 48 },
  content: { paddingHorizontal: space.screen, paddingTop: 8, paddingBottom: 32, gap: 22 },
  message: { marginHorizontal: space.rowHorizontal },
  code: { flexDirection: "row", alignItems: "center", gap: 4, minHeight: 44 },
  segmented: { paddingVertical: 8, paddingHorizontal: 16 },
  remind: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 16, paddingVertical: 6 },
});
