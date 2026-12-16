import { leadFormRequest, type MobileLeadForm } from "@estateos/shared/mobile";
import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams, usePreventRemove } from "expo-router";
import { useMemo, useRef, useState, type ComponentRef } from "react";
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ApiError } from "@/api/client";
import { useLeadForm, useSaveLead } from "@/api/leads";
import { useActionSheet } from "@/components/ui/action-sheet";
import { Glyph } from "@/components/ui/glyph";
import { GroupedSection } from "@/components/ui/grouped-section";
import { ListRow } from "@/components/ui/list-row";
import { PressScale } from "@/components/ui/press-scale";
import { Text } from "@/components/ui/text";
import { useToast } from "@/design/toast";
import { useActiveCompany } from "@/features/company/active-company";
import {
  budgetRanges, COUNTRY_CODES, defaultReminder, hourLabel, newLeadValues, PROPERTY_TYPES, REMINDER_HOURS, reminderDateLabel, reminderDays, splitName, type NewLeadState,
} from "@/features/leads/new-lead-model";
import { ChipButton, ChoiceBox, ChoicePills, FieldBox, FormCard, SheetHero, SwitchRow } from "@/features/leads/new-lead-rich";
import { useColors } from "@/theme";
import { radius, space } from "@/theme/tokens";

const TRANSACTIONS = [{ value: "BUY", label: "Buy" }, { value: "RENT", label: "Rent" }] as const;
const HERO_LINE = "Add a buyer or tenant by hand. It lands in Leads as New.";

/**
 * 08 New Lead in the rich look: a form sheet with a green top, the form as white cards and a pinned
 * green "Add Lead" button. It creates the lead through the web's own endpoint and rules
 * (leadFormRequest), then opens it. `?fromConversationId=` prefills it from an
 * inbox conversation and links the two.
 */
export default function NewLeadScreen() {
  const colors = useColors();
  const { company } = useActiveCompany();
  const { fromConversationId } = useLocalSearchParams<{ fromConversationId?: string }>();
  const form = useLeadForm(company.id, undefined, fromConversationId || undefined);

  if (!form.data) {
    return (
      <View style={[styles.fill, { backgroundColor: colors.groupedBackground }]}>
        <SheetHero title="New Lead" subtitle={HERO_LINE} onClose={() => router.back()} />
        <View style={[styles.sheet, styles.padded, { backgroundColor: colors.groupedBackground }]}>
          {form.isError ? (
            <GroupedSection footer={form.error instanceof ApiError ? form.error.message : "The form did not load."}>
              <ListRow title="Try Again" titleColor="tint" accessory="none" onPress={() => { void form.refetch(); }} />
            </GroupedSection>
          ) : <ActivityIndicator style={styles.loading} color={colors.secondaryLabel} accessibilityLabel="Loading" />}
        </View>
      </View>
    );
  }
  return <NewLeadForm form={form.data} />;
}

function NewLeadForm({ form }: { form: MobileLeadForm }) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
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

  const canAdd = Boolean(state.first.trim()) && !save.isPending;
  const pick = (title: string, actions: { label: string; onPress: () => void }[]) => show({ title, actions });

  return (
    <KeyboardAvoidingView style={[styles.fill, { backgroundColor: colors.groupedBackground }]} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <SheetHero
        title="New Lead"
        subtitle={form.fromConversation ? "From an inbox conversation. The new lead is linked to it." : HERO_LINE}
        onClose={() => router.back()}
      />
      <View style={[styles.sheet, { backgroundColor: colors.groupedBackground }]}>
        <ScrollView ref={scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive">
          {message ? (
            <View style={[styles.message, { borderColor: colors.destructive }]}>
              <Glyph name="warning" size={16} color={colors.destructive} />
              <Text variant="footnote" color="destructive" accessibilityRole="alert" style={styles.fill}>{message}</Text>
            </View>
          ) : null}

          <FormCard symbol="person" title="Contact">
            <View style={styles.pair}>
              <View style={styles.fill}>
                <FieldBox label="First name" placeholder="Huda" value={state.first} onChangeText={value => set("first", value)}
                  autoCapitalize="words" textContentType="givenName" autoComplete="name-given" returnKeyType="next" invalid={invalid.has("fullName")} autoFocus={!form.fromConversation} />
              </View>
              <View style={styles.fill}>
                <FieldBox label="Last name" placeholder="Al Kaabi" value={state.last} onChangeText={value => set("last", value)}
                  autoCapitalize="words" textContentType="familyName" autoComplete="name-family" returnKeyType="next" />
              </View>
            </View>
            <FieldBox
              label="Mobile"
              accessibilityLabel="Mobile number"
              placeholder="50 123 4567"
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
                  onPress={() => pick("Country code", COUNTRY_CODES.map(option => ({ label: option.label, onPress: () => set("code", option.code) })))}
                  style={[styles.code, { borderRightColor: colors.separator }]}
                >
                  <Text variant="body" weight="600" color="tint">{state.code}</Text>
                  <Glyph name="chevronDown" size={10} color={colors.tint} weight="bold" />
                </Pressable>
              )}
            />
            <FieldBox label="Email" placeholder="name@example.com" value={state.email} onChangeText={value => set("email", value)}
              keyboardType="email-address" autoCapitalize="none" autoCorrect={false} textContentType="emailAddress" autoComplete="email" invalid={invalid.has("email")} />
          </FormCard>

          <FormCard symbol="houseBig" title="Requirements">
            <ChoicePills
              label="Transaction"
              options={TRANSACTIONS}
              value={state.transaction}
              // Rent and sale budgets differ, so a budget chosen for the other one is cleared.
              onChange={transaction => setState(current => (current.transaction === transaction ? current : { ...current, transaction, budget: null }))}
            />
            <View style={styles.pair}>
              <View style={styles.fill}>
                <ChoiceBox
                  label="Property type"
                  value={state.propertyType || "Any"}
                  onPress={() => pick("Property type", [{ label: "Any", onPress: () => set("propertyType", "") }, ...PROPERTY_TYPES.map(item => ({ label: item, onPress: () => set("propertyType", item) }))])}
                />
              </View>
              <View style={styles.fill}>
                <ChoiceBox
                  label="Budget"
                  value={state.budget?.label ?? "Any"}
                  onPress={() => pick(state.transaction === "RENT" ? "Yearly rent" : "Budget", [
                    { label: "Any", onPress: () => set("budget", null) },
                    ...budgetRanges(state.transaction).map(range => ({ label: range.label, onPress: () => set("budget", range) })),
                  ])}
                />
              </View>
            </View>
            <FieldBox label="Area" placeholder="Any area, e.g. Yas Island" value={state.area} onChangeText={value => set("area", value)} autoCapitalize="words" returnKeyType="done" />
          </FormCard>

          <FormCard symbol="calendar" title="Assignment and follow-up" footer="EstateOS AI scores the lead once the details are in.">
            {form.canManageAssignments ? (
              <ChoiceBox
                label="Assign to"
                value={assignee?.name ?? "Unassigned"}
                onPress={() => pick("Assign to", [
                  { label: "Unassigned", onPress: () => set("assignee", "") },
                  ...form.assignees.map(member => ({ label: member.name, onPress: () => set("assignee", member.id) })),
                ])}
              />
            ) : (
              <View style={styles.static} accessible accessibilityLabel="Assign to, Me">
                <Text variant="body">Assign to</Text>
                <Text variant="body" color="secondaryLabel">Me</Text>
              </View>
            )}
            <SwitchRow title="Schedule follow-up" value={state.followUp} onValueChange={value => set("followUp", value)} />
            {state.followUp ? (
              <View style={styles.remind}>
                <Text variant="body" style={styles.fill}>Remind me</Text>
                <ChipButton
                  label={reminderDateLabel(state.remind.day)}
                  accessibilityLabel={`Reminder date, ${reminderDateLabel(state.remind.day)}`}
                  onPress={() => pick("Remind me on", days.map(day => ({ label: day.label, onPress: () => set("remind", { ...state.remind, day: day.day }) })))}
                />
                <ChipButton
                  label={hourLabel(state.remind.hour)}
                  accessibilityLabel={`Reminder time, ${hourLabel(state.remind.hour)}, Dubai time`}
                  onPress={() => pick("Remind me at (Dubai time)", REMINDER_HOURS.map(option => ({ label: option.label, onPress: () => set("remind", { ...state.remind, hour: option.hour }) })))}
                />
              </View>
            ) : null}
          </FormCard>
        </ScrollView>

        <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 12), backgroundColor: colors.groupedBackground }]}>
          <PressScale
            scaleTo={0.98}
            accessibilityRole="button"
            accessibilityLabel="Add Lead"
            accessibilityState={{ disabled: !canAdd, busy: save.isPending }}
            disabled={!canAdd}
            onPress={add}
            style={!canAdd && !save.isPending ? styles.dim : null}
          >
            <LinearGradient colors={[colors.heroStart, colors.heroEnd]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.addButton}>
              {save.isPending
                ? <ActivityIndicator color="#FFFFFF" accessibilityLabel="Adding" />
                : <Text variant="headline" style={{ color: colors.onHero }}>Add Lead</Text>}
              <View style={styles.addArrow}><Glyph name="arrowRight" size={14} color={colors.heroEnd} weight="bold" /></View>
            </LinearGradient>
          </PressScale>
        </View>
      </View>
      {sheet}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  sheet: { flex: 1, marginTop: -24, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, overflow: "hidden" },
  padded: { padding: space.screen, paddingTop: 24 },
  loading: { marginTop: 48 },
  content: { paddingHorizontal: space.screen, paddingTop: 20, paddingBottom: 24, gap: 14 },
  message: { flexDirection: "row", alignItems: "flex-start", gap: 8, borderWidth: 1, borderRadius: 16, borderCurve: "continuous", padding: 12 },
  pair: { flexDirection: "row", gap: 10 },
  code: { flexDirection: "row", alignItems: "center", gap: 4, minHeight: 44, paddingRight: 10, borderRightWidth: StyleSheet.hairlineWidth },
  static: { minHeight: 48, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  remind: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 8 },
  bar: { paddingHorizontal: space.screen, paddingTop: 10 },
  addButton: { height: 56, borderRadius: 28, borderCurve: "continuous", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10 },
  addArrow: { position: "absolute", right: 8, width: 40, height: 40, borderRadius: 20, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center" },
  dim: { opacity: 0.5 },
});
