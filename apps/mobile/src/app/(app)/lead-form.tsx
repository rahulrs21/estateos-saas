import {
  initialLeadFormValues,
  leadFormRequest,
  LEAD_PRIORITIES,
  type LeadFormField,
  type MobileLeadForm,
  type MobileLeadFormValues,
} from "@estateos/shared/mobile";
import { leadPriorityLabels } from "@estateos/shared/leads";
import { router, Stack, useLocalSearchParams, usePreventRemove } from "expo-router";
import { useMemo, useRef, useState, type ComponentRef, type ReactNode } from "react";
import { ActivityIndicator, Alert, ScrollView, StyleSheet, View } from "react-native";

import { ApiError } from "@/api/client";
import { useLeadForm, useSaveLead } from "@/api/leads";
import { useActionSheet } from "@/components/ui/action-sheet";
import { Glyph } from "@/components/ui/glyph";
import { FilterPill } from "@/components/ui/pill";
import { ChipButton, ChoiceBox, FieldBox, FormCard } from "@/components/ui/rich-form";
import { RichSheet } from "@/components/ui/rich-sheet";
import { Text } from "@/components/ui/text";
import { useToast } from "@/components/ui/toast";
import { useActiveCompany } from "@/features/company/active-company";
import { followUpPresets } from "@/lib/follow-up-presets";
import { useColors } from "@/theme";

const TRANSACTIONS = [["BUY", "Buy"], ["RENT", "Rent"], ["INVEST", "Invest"]] as const;
const PROPERTY_TYPES = ["Apartment", "Villa", "Townhouse", "Penthouse", "Office", "Retail", "Land"];
const BEDROOMS = ["Studio", "1", "2", "3", "4", "5+"];

const close = () => router.back();

/** Create a lead, or edit one (`?leadId=`). Same fields, rules and endpoints as the web's lead form. */
export default function LeadFormScreen() {
  const { leadId, fromConversationId } = useLocalSearchParams<{ leadId?: string; fromConversationId?: string }>();
  const { company } = useActiveCompany();
  const colors = useColors();
  const form = useLeadForm(company.id, leadId || undefined, leadId ? undefined : fromConversationId || undefined);
  const title = leadId ? "Edit Lead" : "New Lead";

  if (form.isPending) {
    return (
      <RichSheet title={title} subtitle="Loading the lead" onClose={close}>
        <View style={styles.state}><ActivityIndicator color={colors.secondaryLabel} accessibilityLabel="Loading the form" /></View>
      </RichSheet>
    );
  }
  if (form.isError) {
    const unavailable = form.error instanceof ApiError && (form.error.status === 404 || form.error.status === 400);
    return (
      <RichSheet title={title} subtitle={unavailable ? "Not available" : "Something went wrong"} onClose={close}>
        <FormCard symbol="warning" title={unavailable ? "This lead is unavailable" : "The form did not load"}>
          <Text variant="subhead" color="secondaryLabel">
            {unavailable ? "It may have been removed, or it is no longer shared with you." : form.error instanceof ApiError ? form.error.message : "Check your connection and try again."}
          </Text>
          {unavailable ? null : <View style={styles.retry}><ChipButton label="Try Again" accessibilityLabel="Try again" onPress={() => { void form.refetch(); }} /></View>}
        </FormCard>
      </RichSheet>
    );
  }
  if (form.data.lead?.archived) {
    return (
      <RichSheet title={title} subtitle={form.data.lead.fullName} onClose={close}>
        <FormCard symbol="warning" title="Archived leads cannot be edited">
          <Text variant="subhead" color="secondaryLabel">Its details and history stay available on the lead.</Text>
        </FormCard>
      </RichSheet>
    );
  }
  return <LeadEditor form={form.data} title={title} />;
}

function LeadEditor({ form, title }: { form: MobileLeadForm; title: string }) {
  const colors = useColors();
  const toast = useToast();
  const { show, sheet } = useActionSheet();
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
  /** A pick-one field as a grey box that opens the choices; `emptyLabel` is the "none" choice. */
  const option = (field: "sourceId" | "branchId" | "assignedMembershipId", label: string, options: { value: string; label: string }[], emptyLabel?: string) => {
    const current = options.find(item => item.value === values[field])?.label ?? emptyLabel ?? "Choose";
    return (
      <ChoiceBox
        label={label}
        value={current}
        onPress={() => {
          if (save.isPending) return;
          show({
            title: label,
            actions: [
              ...(emptyLabel ? [{ label: emptyLabel, onPress: () => set(field)("") }] : []),
              ...options.map(item => ({ label: item.label, onPress: () => set(field)(item.value) })),
            ],
          });
        }}
      />
    );
  };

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
    <RichSheet
      title={title}
      subtitle={form.lead ? form.lead.fullName : "Add a buyer or tenant"}
      onClose={close}
      message={message}
      scrollRef={scroll}
      action={{ title: creating ? "Create Lead" : "Save Changes", busyLabel: "Saving", busy: save.isPending, onPress: submit }}
    >
      {/* Unsaved work cannot be swiped away: the discard question asks first. */}
      <Stack.Screen options={{ title, gestureEnabled: !(dirty && !save.isSuccess) }} />

      {form.fromConversation ? (
        <View style={[styles.note, { backgroundColor: colors.circleFill }]} accessibilityRole="text">
          <Glyph name={form.fromConversation.channel === "EMAIL" ? "envelope" : "bubble"} size={16} color={colors.tint} />
          <Text variant="footnote" style={styles.grow}>
            {`From the ${form.fromConversation.channel === "EMAIL" ? "email" : "WhatsApp"} conversation with ${form.fromConversation.customerIdentity}. The conversation is linked to the new lead${form.fromConversation.adHeadline ? `, and the lead's source is the ad the customer came from (${form.fromConversation.adHeadline})` : ""}.`}
          </Text>
        </View>
      ) : null}

      <FormCard symbol="person" title="Customer" footer="Contact details stay within your company. Fields marked * are required.">
        <FieldBox label="Full name *" {...text("fullName")} autoComplete="name" textContentType="name" autoCapitalize="words" maxLength={160} returnKeyType="next" />
        <FieldBox label="Phone" {...text("phone")} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" maxLength={32} placeholder="+971 50 123 4567" />
        <FieldBox label="Email" {...text("email")} keyboardType="email-address" autoComplete="email" textContentType="emailAddress" autoCapitalize="none" autoCorrect={false} maxLength={254} placeholder="name@example.com" />
        <FieldBox label="Other phone" {...text("alternatePhone")} keyboardType="phone-pad" maxLength={32} />
        <FieldBox label="Nationality" {...text("nationality")} autoCapitalize="words" maxLength={80} />
      </FormCard>

      <FormCard symbol="houseBig" title="Requirements">
        <Choices label="Looking to">
          {TRANSACTIONS.map(([value, label]) => (
            <FilterPill key={value} choice label={label} selected={values.transactionType === value} onPress={() => set("transactionType")(value)} />
          ))}
        </Choices>
        <FieldBox label="Property type" {...text("propertyType")} autoCapitalize="words" maxLength={80} placeholder="Apartment, villa, office…" />
        <Choices>
          {PROPERTY_TYPES.map(type => (
            <FilterPill key={type} choice label={type} selected={values.propertyType === type} onPress={() => set("propertyType")(values.propertyType === type ? "" : type)} />
          ))}
        </Choices>
        <FieldBox label="Preferred location" {...text("preferredLocation")} autoCapitalize="words" maxLength={160} placeholder="Area or community" />
        <FieldBox label="Project or property interest" {...text("propertyInterest")} maxLength={500} placeholder="Project name or requirement" />
        <View style={styles.row}>
          <View style={styles.grow}><FieldBox label="Minimum budget" {...text("budgetMin")} keyboardType="decimal-pad" placeholder="No minimum" /></View>
          <View style={styles.grow}><FieldBox label="Maximum budget" {...text("budgetMax")} keyboardType="decimal-pad" placeholder="No maximum" /></View>
        </View>
        <View style={styles.row}>
          <View style={styles.currency}><FieldBox label="Currency" {...text("currency")} autoCapitalize="characters" autoCorrect={false} maxLength={3} /></View>
          <View style={styles.grow}><FieldBox label="Bedrooms" {...text("bedroomPreference")} maxLength={40} placeholder="Studio, 2, 3+…" /></View>
        </View>
        <Choices>
          {BEDROOMS.map(count => (
            <FilterPill key={count} choice label={count} selected={values.bedroomPreference === count} onPress={() => set("bedroomPreference")(values.bedroomPreference === count ? "" : count)} />
          ))}
        </Choices>
      </FormCard>

      <FormCard
        symbol="people"
        title="Source and responsibility"
        footer={form.canManageAssignments
          ? creating && (form.role === "OWNER" || form.role === "ADMIN")
            ? "Leave Unassigned to use the company's round robin rule when it applies."
            : "Only active agents in this company can be assigned."
          : undefined}
      >
        {option("sourceId", "Lead source", sourceOptions, "Manual / not specified")}
        {creating && !form.fromConversation ? (
          <>
            <FieldBox label="Campaign" {...text("campaign")} maxLength={200} autoCorrect={false} placeholder="Optional: the campaign or ad" />
            {form.campaigns.length ? (
              <Choices>
                {form.campaigns.slice(0, 8).map(campaign => (
                  <FilterPill key={campaign.key} choice label={campaign.label} selected={values.campaign === campaign.label} onPress={() => set("campaign")(values.campaign === campaign.label ? "" : campaign.label)} />
                ))}
              </Choices>
            ) : null}
          </>
        ) : null}
        <Choices label="Priority">
          {LEAD_PRIORITIES.map(priority => (
            <FilterPill key={priority} choice label={leadPriorityLabels[priority]} selected={values.priority === priority} onPress={() => set("priority")(priority)} />
          ))}
        </Choices>
        {form.branches.length ? option("branchId", "Branch", form.branches.map(branch => ({ value: branch.id, label: branch.name })), "No branch") : null}
        {form.canManageAssignments ? (
          option("assignedMembershipId", "Assigned agent", form.assignees.map(member => ({ value: member.id, label: member.name })), "Unassigned")
        ) : (
          <View style={styles.locked} accessible accessibilityLabel="Assigned agent: you">
            <Text variant="footnote" weight="600" color="secondaryLabel">Assigned agent</Text>
            <Text variant="body">You</Text>
          </View>
        )}
      </FormCard>

      {creating ? (
        <FormCard symbol="calendar" title="Next step" footer="Optional. Times are Dubai time.">
          <Choices label="Follow up">
            <FilterPill choice label="None" selected={!values.initialFollowUpAt} onPress={() => set("initialFollowUpAt")(null)} />
            {presets.map(preset => (
              <FilterPill key={preset.key} choice label={preset.label} selected={values.initialFollowUpAt === preset.at} onPress={() => set("initialFollowUpAt")(preset.at)} />
            ))}
          </Choices>
          {values.initialFollowUpAt ? (
            <>
              <Text variant="footnote" color="secondaryLabel">{presets.find(preset => preset.at === values.initialFollowUpAt)?.when}</Text>
              <FieldBox label="Follow-up title" {...text("initialFollowUpNote")} maxLength={500} placeholder="Call to discuss requirements" />
            </>
          ) : null}
          {errors.initialFollowUpAt ? <Text variant="footnote" color="destructive">{errors.initialFollowUpAt}</Text> : null}
          <FieldBox label="Note" {...text("initialNote")} multiline maxLength={4000} placeholder="Conversation summary, requirements or preferences" />
        </FormCard>
      ) : (
        <Text variant="footnote" color="secondaryLabel" style={styles.hint}>{"Change the stage, add notes and follow-ups from the lead's page. Its history is kept when you save."}</Text>
      )}
      {sheet}
    </RichSheet>
  );
}

function Choices({ label, children }: { label?: string; children: ReactNode }) {
  return (
    <View style={styles.choices}>
      {label ? <Text variant="footnote" weight="600" color="secondaryLabel">{label}</Text> : null}
      <View style={styles.chipRow} accessibilityRole="radiogroup">{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  state: { minHeight: 200, alignItems: "center", justifyContent: "center" },
  retry: { flexDirection: "row" },
  choices: { gap: 6 },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  row: { flexDirection: "row", gap: 10 },
  currency: { width: 96 },
  locked: { gap: 4 },
  hint: { textAlign: "center", paddingHorizontal: 8 },
  note: { flexDirection: "row", gap: 8, alignItems: "flex-start", padding: 12, borderRadius: 16, borderCurve: "continuous" },
});
