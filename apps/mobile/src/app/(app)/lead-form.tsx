import {
  initialLeadFormValues,
  leadFormRequest,
  LEAD_PRIORITIES,
  type LeadFormField,
  type MobileLeadForm,
  type MobileLeadFormValues,
} from "@estateos/shared/mobile";
import { leadPriorityLabels } from "@estateos/shared/leads";
import { radius, spacing } from "@estateos/shared/tokens";
import { router, Stack, useLocalSearchParams, usePreventRemove } from "expo-router";
import { useMemo, useRef, useState, type ComponentRef, type ReactNode } from "react";
import { Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ApiError } from "@/api/client";
import { useLeadForm, useSaveLead } from "@/api/leads";
import { Button } from "@/design/button";
import { FilterChip } from "@/design/chip";
import { Icon } from "@/design/icon";
import { OptionField } from "@/design/option-field";
import { Skeleton } from "@/design/skeleton";
import { EmptyState, ErrorState } from "@/design/states";
import { Text } from "@/design/text";
import { TextField } from "@/design/text-field";
import { useTheme } from "@/design/theme";
import { useToast } from "@/design/toast";
import { useActiveCompany } from "@/features/company/active-company";
import { followUpPresets } from "@/lib/follow-up-presets";

const TRANSACTIONS = [["BUY", "Buy"], ["RENT", "Rent"], ["INVEST", "Invest"]] as const;
const PROPERTY_TYPES = ["Apartment", "Villa", "Townhouse", "Penthouse", "Office", "Retail", "Land"];
const BEDROOMS = ["Studio", "1", "2", "3", "4", "5+"];

/** Create a lead, or edit one (`?leadId=`). Same fields, rules and endpoints as the web's lead form. */
export default function LeadFormScreen() {
  const { leadId, fromConversationId } = useLocalSearchParams<{ leadId?: string; fromConversationId?: string }>();
  const { company } = useActiveCompany();
  const form = useLeadForm(company.id, leadId || undefined, leadId ? undefined : fromConversationId || undefined);
  const title = leadId ? "Edit lead" : "New lead";

  if (form.isPending) {
    return (
      <View style={styles.loading}>
        <Stack.Screen options={{ title }} />
        {Array.from({ length: 5 }, (_, index) => <Skeleton key={index} height={index === 0 ? 20 : 52} rounded={radius.lg} />)}
      </View>
    );
  }
  if (form.isError) {
    const unavailable = form.error instanceof ApiError && (form.error.status === 404 || form.error.status === 400);
    return (
      <>
        <Stack.Screen options={{ title }} />
        {unavailable
          ? <EmptyState icon="leads" title="This lead is unavailable" message="It may have been removed, or it is no longer shared with you." />
          : <ErrorState message={form.error instanceof ApiError ? form.error.message : "The form did not load."} onRetry={() => form.refetch()} retrying={form.isRefetching} />}
      </>
    );
  }
  if (form.data.lead?.archived) {
    return (
      <>
        <Stack.Screen options={{ title }} />
        <EmptyState icon="leads" title="Archived leads cannot be edited" message="Its details and history stay available on the lead." />
      </>
    );
  }
  return <LeadEditor form={form.data} title={title} />;
}

function LeadEditor({ form, title }: { form: MobileLeadForm; title: string }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const save = useSaveLead(form.companyId);
  const initial = useMemo(() => initialLeadFormValues(form), [form]);
  const [values, setValues] = useState<MobileLeadFormValues>(initial);
  const [errors, setErrors] = useState<Partial<Record<LeadFormField, string>>>({});
  const [message, setMessage] = useState<string | null>(null);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const presets = useMemo(() => followUpPresets(), []);
  const creating = !form.lead;
  const dirty = JSON.stringify(values) !== JSON.stringify(initial);

  const allowLeave = usePreventRemove(dirty && !save.isSuccess, ({ repeat }) => {
    Alert.alert(creating ? "Discard this lead?" : "Discard your changes?", "What you entered will not be saved.", [
      { text: "Keep editing", style: "cancel" },
      { text: "Discard", style: "destructive", onPress: repeat },
    ]);
  });

  const set = <K extends LeadFormField>(field: K) => (value: MobileLeadFormValues[K]) => {
    setValues(current => ({ ...current, [field]: value }));
    if (errors[field]) setErrors(current => ({ ...current, [field]: undefined }));
  };
  const text = (field: LeadFormField) => ({
    value: String(values[field] ?? ""),
    onChangeText: set(field) as (value: string) => void,
    error: errors[field],
    editable: !save.isPending,
  });

  function submit() {
    if (save.isPending) return;
    setMessage(null);
    const request = leadFormRequest(values, form);
    if (!request.ok) {
      setErrors(request.fieldErrors);
      setMessage(request.message);
      scroll.current?.scrollTo({ y: 0, animated: true });
      return;
    }
    setErrors({});
    save.mutate(request, {
      onSuccess: saved => {
        allowLeave();
        const done = saved.linkedConversation ? "Lead created and linked to the conversation" : creating ? "Lead created" : "Lead updated";
        toast(saved.notice ? `${done}. ${saved.notice}` : done);
        router.back();
        // From a conversation, the member stays in the inbox; otherwise the new lead opens.
        if (saved.leadId && !form.fromConversation) router.push({ pathname: "/lead/[leadId]", params: { leadId: saved.leadId } });
      },
      onError: error => {
        setMessage(error instanceof ApiError ? error.message : "The lead could not be saved. Try again.");
        scroll.current?.scrollTo({ y: 0, animated: true });
      },
    });
  }

  const sourceOptions = [
    ...(form.lead?.source && !form.lead.sourceId ? [{ value: "legacy", label: `${form.lead.source} (existing)` }] : []),
    ...form.sources.map(source => ({ value: source.id, label: source.name })),
  ];

  return (
    <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === "ios" ? "padding" : undefined} keyboardVerticalOffset={Platform.OS === "ios" ? 56 : 0}>
      {/* Unsaved work cannot be swiped away: the discard question asks first. */}
      <Stack.Screen options={{ title, gestureEnabled: !(dirty && !save.isSuccess) }} />
      <ScrollView ref={scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive">
        {message ? (
          <View style={[styles.banner, { backgroundColor: colors.muted }]} accessibilityRole="alert" accessibilityLiveRegion="assertive">
            <Icon name="warning" size={16} color={colors.destructive} />
            <Text variant="footnote" tone="destructive" style={styles.bannerText}>{message}</Text>
          </View>
        ) : null}

        {form.fromConversation ? (
          <View style={[styles.banner, { backgroundColor: colors.muted }]} accessibilityRole="text">
            <Icon name={form.fromConversation.channel === "EMAIL" ? "mail" : "message"} size={16} color={colors.mutedForeground} />
            <Text variant="footnote" tone="muted" style={styles.bannerText}>
              {`From the ${form.fromConversation.channel === "EMAIL" ? "email" : "WhatsApp"} conversation with ${form.fromConversation.customerIdentity}. The conversation is linked to the new lead${form.fromConversation.adHeadline ? `, and the lead's source is the ad the customer came from (${form.fromConversation.adHeadline})` : ""}.`}
            </Text>
          </View>
        ) : null}

        <Section title="Customer" footer={`Contact details stay within your company. Fields marked * are required.`}>
          <TextField label="Full name *" {...text("fullName")} autoComplete="name" textContentType="name" autoCapitalize="words" maxLength={160} returnKeyType="next" />
          <TextField label="Phone" {...text("phone")} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" maxLength={32} placeholder="+971 50 123 4567" />
          <TextField label="Email" {...text("email")} keyboardType="email-address" autoComplete="email" textContentType="emailAddress" autoCapitalize="none" autoCorrect={false} maxLength={254} placeholder="name@example.com" />
          <TextField label="Other phone" {...text("alternatePhone")} keyboardType="phone-pad" maxLength={32} />
          <TextField label="Nationality" {...text("nationality")} autoCapitalize="words" maxLength={80} />
        </Section>

        <Section title="Requirements">
          <Choices label="Looking to">
            {TRANSACTIONS.map(([value, label]) => (
              <FilterChip key={value} label={label} selected={values.transactionType === value} onPress={() => set("transactionType")(value)} />
            ))}
          </Choices>
          <TextField label="Property type" {...text("propertyType")} autoCapitalize="words" maxLength={80} placeholder="Apartment, villa, office…" />
          <Choices>
            {PROPERTY_TYPES.map(type => (
              <FilterChip key={type} label={type} selected={values.propertyType === type} onPress={() => set("propertyType")(values.propertyType === type ? "" : type)} />
            ))}
          </Choices>
          <TextField label="Preferred location" {...text("preferredLocation")} autoCapitalize="words" maxLength={160} placeholder="Area or community" />
          <TextField label="Project or property interest" {...text("propertyInterest")} maxLength={500} placeholder="Project name or requirement" />
          <View style={styles.row}>
            <View style={styles.grow}><TextField label="Minimum budget" {...text("budgetMin")} keyboardType="decimal-pad" placeholder="No minimum" /></View>
            <View style={styles.grow}><TextField label="Maximum budget" {...text("budgetMax")} keyboardType="decimal-pad" placeholder="No maximum" /></View>
          </View>
          <View style={styles.row}>
            <View style={styles.currency}><TextField label="Currency" {...text("currency")} autoCapitalize="characters" autoCorrect={false} maxLength={3} /></View>
            <View style={styles.grow}><TextField label="Bedrooms" {...text("bedroomPreference")} maxLength={40} placeholder="Studio, 2, 3+…" /></View>
          </View>
          <Choices>
            {BEDROOMS.map(count => (
              <FilterChip key={count} label={count} selected={values.bedroomPreference === count} onPress={() => set("bedroomPreference")(values.bedroomPreference === count ? "" : count)} />
            ))}
          </Choices>
        </Section>

        <Section title="Source and responsibility">
          <OptionField label="Lead source" value={values.sourceId} options={sourceOptions} emptyLabel="Manual / not specified" onChange={set("sourceId")} disabled={save.isPending} />
          {creating && !form.fromConversation ? (
            <>
              <TextField label="Campaign" {...text("campaign")} maxLength={200} autoCorrect={false} placeholder="Optional: the campaign or ad" />
              {form.campaigns.length ? (
                <Choices>
                  {form.campaigns.slice(0, 8).map(campaign => (
                    <FilterChip key={campaign.key} label={campaign.label} icon="megaphone" selected={values.campaign === campaign.label} onPress={() => set("campaign")(values.campaign === campaign.label ? "" : campaign.label)} />
                  ))}
                </Choices>
              ) : null}
            </>
          ) : null}
          <Choices label="Priority">
            {LEAD_PRIORITIES.map(priority => (
              <FilterChip key={priority} label={leadPriorityLabels[priority]} selected={values.priority === priority} onPress={() => set("priority")(priority)} />
            ))}
          </Choices>
          {form.branches.length ? (
            <OptionField label="Branch" value={values.branchId} options={form.branches.map(branch => ({ value: branch.id, label: branch.name }))} emptyLabel="No branch" onChange={set("branchId")} disabled={save.isPending} />
          ) : null}
          {form.canManageAssignments ? (
            <OptionField
              label="Assigned agent"
              value={values.assignedMembershipId}
              options={form.assignees.map(member => ({ value: member.id, label: member.name }))}
              emptyLabel="Unassigned"
              onChange={set("assignedMembershipId")}
              disabled={save.isPending}
              hint={creating && (form.role === "OWNER" || form.role === "ADMIN")
                ? "Leave Unassigned to use the company's round robin rule when it applies."
                : "Only active agents in this company can be assigned."}
            />
          ) : (
            <View style={styles.locked} accessible accessibilityLabel="Assigned agent: you">
              <Text variant="footnote" weight="600" tone="muted">Assigned agent</Text>
              <Text>You</Text>
            </View>
          )}
        </Section>

        {creating ? (
          <Section title="Next step" footer="Optional. Times are Dubai time.">
            <Choices label="Follow up">
              <FilterChip label="None" selected={!values.initialFollowUpAt} onPress={() => set("initialFollowUpAt")(null)} />
              {presets.map(preset => (
                <FilterChip key={preset.key} label={preset.label} icon="calendar" selected={values.initialFollowUpAt === preset.at} onPress={() => set("initialFollowUpAt")(preset.at)} />
              ))}
            </Choices>
            {values.initialFollowUpAt ? (
              <>
                <Text variant="footnote" tone="muted">{presets.find(preset => preset.at === values.initialFollowUpAt)?.when}</Text>
                <TextField label="Follow-up title" {...text("initialFollowUpNote")} maxLength={500} placeholder="Call to discuss requirements" />
              </>
            ) : null}
            {errors.initialFollowUpAt ? <Text variant="footnote" tone="destructive">{errors.initialFollowUpAt}</Text> : null}
            <TextField label="Note" {...text("initialNote")} multiline textAlignVertical="top" maxLength={4000} style={styles.note} placeholder="Conversation summary, requirements or preferences" />
          </Section>
        ) : (
          <Text variant="footnote" tone="muted" style={styles.hint}>{"Change the stage, add notes and follow-ups from the lead's page. Its history is kept when you save."}</Text>
        )}
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: insets.bottom + spacing[3], borderTopColor: colors.border, backgroundColor: colors.background }]}>
        <Button title={creating ? "Create lead" : "Save changes"} loading={save.isPending} onPress={submit} />
      </View>
    </KeyboardAvoidingView>
  );
}

function Section({ title, footer, children }: { title: string; footer?: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text variant="headline" accessibilityRole="header">{title}</Text>
      {children}
      {footer ? <Text variant="caption" tone="muted">{footer}</Text> : null}
    </View>
  );
}

function Choices({ label, children }: { label?: string; children: ReactNode }) {
  return (
    <View style={styles.choices}>
      {label ? <Text variant="footnote" weight="600" tone="muted">{label}</Text> : null}
      <View style={styles.chipRow}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  loading: { padding: spacing[4], gap: spacing[4] },
  content: { padding: spacing[4], paddingBottom: spacing[8], gap: spacing[8] },
  section: { gap: spacing[4] },
  choices: { gap: spacing[2] },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: spacing[2] },
  row: { flexDirection: "row", gap: spacing[3] },
  grow: { flex: 1 },
  currency: { width: 96 },
  note: { minHeight: 120 },
  locked: { gap: spacing[1] },
  hint: { marginTop: -spacing[4] },
  banner: { flexDirection: "row", gap: spacing[2], alignItems: "flex-start", padding: spacing[3], borderRadius: radius.md },
  bannerText: { flex: 1 },
  footer: { paddingHorizontal: spacing[4], paddingTop: spacing[3], borderTopWidth: StyleSheet.hairlineWidth },
});
