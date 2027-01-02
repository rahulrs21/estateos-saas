import { DEAL_STAGE_LABELS, DEAL_TYPE_LABELS, DEAL_TYPES, formatPrice, priceInput } from "@estateos/shared/deals";
import {
  dealPriceLabel, dealTermsBody, dealTermsLocked, dealValues, newDealBody, newDealValues,
  type DealFormField, type DealFormValues, type MobileDealDetail, type MobileLeadDeals,
} from "@estateos/shared/mobile";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState, type ComponentRef } from "react";
import { StyleSheet, View, type ScrollView } from "react-native";

import { ApiError } from "@/api/client";
import { useChangeDeal, useCreateDeal, useDeal, useDealPropertyChoices, useLeadDeals } from "@/api/deals";
import { useActionSheet } from "@/components/ui/action-sheet";
import { FilterPill } from "@/components/ui/pill";
import { ChipButton, ChoiceBox, FieldBox, FormCard, SelectRow } from "@/components/ui/rich-form";
import { RichSheet } from "@/components/ui/rich-sheet";
import { Text } from "@/components/ui/text";
import { useActiveCompany } from "@/features/company/active-company";
import { DealSheetLoading } from "@/features/deals/deal-sheet-loading";
import { openDeal } from "@/features/deals/deal-row";
import { PriceField } from "@/features/inventory/form-parts";
import { useFinish } from "@/lib/action-done";
import { useDiscardGuard } from "@/lib/use-discard-guard";

const close = () => router.back();
const SEARCH_DELAY_MS = 300;

/** What the form opened with, so a refresh never replaces what someone is typing. */
type Opened = { lead: MobileLeadDeals; deal: null } | { lead: null; deal: MobileDealDetail["deal"] };

/** Creates a deal from a lead (`?leadId=`), or changes the terms of an open one (`?dealId=`). */
export default function DealFormScreen() {
  const { leadId = "", dealId = "" } = useLocalSearchParams<{ leadId?: string; dealId?: string }>();
  const { company } = useActiveCompany();
  const lead = useLeadDeals(company.id, leadId, !dealId);
  const deal = useDeal(company.id, dealId);
  const [opened, setOpened] = useState<Opened | null>(null);
  const editable = deal.data?.deal.canEdit && deal.data.deal.status === "OPEN";
  if (!opened && dealId && deal.data && editable && !deal.isFetching) setOpened({ lead: null, deal: deal.data.deal });
  if (!opened && !dealId && lead.data && !lead.data.blocked && !lead.isFetching) setOpened({ lead: lead.data, deal: null });
  if (opened) return <Form companyId={company.id} opened={opened} />;
  const refused = dealId ? (deal.data && !editable ? "This deal is closed, or belongs to a colleague, so its terms cannot be changed." : null) : lead.data?.blocked ?? null;
  return <DealSheetLoading title={dealId ? "Edit Deal Terms" : "Create Deal"} query={dealId ? deal : lead} refused={refused} />;
}

function Form({ companyId, opened }: { companyId: string; opened: Opened }) {
  const { lead, deal } = opened;
  const finish = useFinish();
  const { show, sheet } = useActionSheet();
  const create = useCreateDeal(companyId);
  const change = useChangeDeal(companyId, deal?.id ?? "");
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const [initial] = useState(() => (deal ? dealValues(deal) : newDealValues(lead)));
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<Partial<Record<DealFormField, string>>>({});
  const [message, setMessage] = useState<string | null>(null);
  const guard = useDiscardGuard(JSON.stringify(values) !== JSON.stringify(initial), { title: deal ? "Discard your changes?" : "Discard this deal?", message: "What you entered will not be saved." });
  const busy = create.isPending || change.isPending;
  const locked = deal !== null && dealTermsLocked(deal);

  const set = (next: Partial<DealFormValues>) => {
    if (busy) return;
    setValues(current => ({ ...current, ...next }));
    setErrors(current => ({ ...current, ...Object.fromEntries(Object.keys(next).map(field => [field, undefined])) }));
  };
  const text = (field: "price" | "deposit" | "completion" | "notes") => ({ value: values[field], onChangeText: (value: string) => set({ [field]: value }), error: errors[field], editable: !busy });
  const fail = (reason: string) => {
    setMessage(reason);
    scroll.current?.scrollTo({ y: 0, animated: true });
  };
  const failed = (error: unknown) => fail(error instanceof ApiError ? error.message : "The deal could not be saved. Try again.");

  function submit() {
    if (busy) return;
    const form = deal ? dealTermsBody(values, deal.revision) : newDealBody(values, lead);
    if (!form.ok) { setErrors(form.fieldErrors); fail(form.message); return; }
    setErrors({});
    setMessage(null);
    if (deal) {
      change.mutate({ path: "", method: "PATCH", body: form.body }, { onSuccess: () => { guard.leave(); finish("Deal updated", () => router.back()); }, onError: failed });
      return;
    }
    create.mutate(form.body, { onSuccess: saved => { guard.leave(); finish("Deal created", () => { router.back(); openDeal(saved.id); }); }, onError: failed });
  }

  const stays = lead?.leadStatus === "WON" || lead?.leadStatus === "CONVERTED" || lead?.leadStatus === "NEGOTIATION";
  return (
    <RichSheet
      title={deal ? "Edit Deal Terms" : "Create Deal"}
      subtitle={deal ? `${deal.client} · ${deal.reference}` : `For ${lead.leadName}`}
      onClose={close}
      message={message}
      scrollRef={scroll}
      action={{ title: deal ? "Save Changes" : "Create Deal", busyLabel: "Saving", busy, onPress: submit }}
    >
      <Stack.Screen options={{ gestureEnabled: !guard.guarding }} />
      <FormCard
        symbol="flag"
        title="Kind of Deal"
        footer={locked ? `The deal is at ${DEAL_STAGE_LABELS[deal!.stage]}. Move it back to Offer to change this or the property.` : deal || stays ? undefined : "The lead moves to Negotiation."}
      >
        <View style={styles.choices} accessibilityRole="radiogroup">
          {DEAL_TYPES.map(type => <FilterPill key={type} choice label={DEAL_TYPE_LABELS[type]} selected={values.type === type} disabled={locked || busy} onPress={() => set({ type })} />)}
        </View>
      </FormCard>
      <PropertyCard companyId={companyId} values={values} error={errors.property ?? errors.propertyText} disabled={locked || busy} onChange={set} />
      <FormCard symbol="doc" title="Terms" footer="Fields marked * are required. EstateOS only records these amounts.">
        <PriceField label={`${dealPriceLabel(values.type)} (AED) *`} {...text("price")} />
        <PriceField label="Deposit (AED)" {...text("deposit")} />
        <FieldBox label="Expected completion" {...text("completion")} placeholder="2027-03-31" keyboardType="numbers-and-punctuation" autoCorrect={false} maxLength={10} />
        {lead?.administers ? (
          <ChoiceBox
            label="Responsible agent"
            value={lead.members.find(member => member.id === values.agentId)?.name ?? "You"}
            onPress={() => show({ title: "Responsible agent", actions: lead.members.map(member => ({ label: member.name, selected: member.id === values.agentId, onPress: () => set({ agentId: member.id }) })) })}
          />
        ) : null}
        <FieldBox label="Notes" {...text("notes")} placeholder="Payment terms, conditions of the offer" multiline maxLength={4000} />
      </FormCard>
      {sheet}
    </RichSheet>
  );
}

/** One field for both: pick a property from inventory, or keep what was typed when it is not there. */
function PropertyCard({ companyId, values, error, disabled, onChange }: { companyId: string; values: DealFormValues; error?: string; disabled: boolean; onChange: (change: Partial<DealFormValues>) => void }) {
  const [term, setTerm] = useState("");
  const { property, propertyText } = values;
  useEffect(() => {
    const timer = setTimeout(() => setTerm(property || disabled ? "" : propertyText), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [property, propertyText, disabled]);
  const choices = useDealPropertyChoices(companyId, term);
  const found = property || term.trim().length < 2 ? undefined : choices.data;
  return (
    <FormCard symbol="building" title="Property *" footer={property || disabled ? undefined : found?.length === 0 ? "Nothing in your inventory matches, so the deal will use the name you typed." : "Pick one from your inventory, or type the name."}>
      {property ? (
        <>
          <Text variant="body" weight="600">{property.label}</Text>
          {disabled ? null : <View style={styles.start}><ChipButton label="Choose Another" accessibilityLabel="Choose another property" onPress={() => onChange({ property: null, propertyText: "" })} /></View>}
        </>
      ) : (
        <FieldBox label="Reference, unit, project or community" value={propertyText} onChangeText={value => onChange({ propertyText: value })} error={error} editable={!disabled} maxLength={200} autoCorrect={false} />
      )}
      {found?.map(choice => (
        <SelectRow
          key={choice.id}
          title={choice.label}
          subtitle={[choice.price ? formatPrice(choice.price) : null, choice.detail].filter(Boolean).join(" · ")}
          selected={false}
          onPress={() => onChange({ property: { id: choice.id, label: choice.label }, propertyText: "", ...(choice.price && !values.price ? { price: priceInput(choice.price) } : {}) })}
        />
      ))}
    </FormCard>
  );
}

const styles = StyleSheet.create({
  choices: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  start: { alignItems: "flex-start" },
});
