import { DEAL_PARTY_LABELS, DEAL_PARTY_ROLES } from "@estateos/shared/deals";
import { canAddDealPerson, dealPersonBody, newDealPerson, type DealPersonValues, type MobileDealDetail } from "@estateos/shared/mobile";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { ApiError } from "@/api/client";
import { useChangeDeal, useDeal } from "@/api/deals";
import { FilterPill } from "@/components/ui/pill";
import { FieldBox, FormCard } from "@/components/ui/rich-form";
import { RichSheet } from "@/components/ui/rich-sheet";
import { useActiveCompany } from "@/features/company/active-company";
import { DealSheetLoading } from "@/features/deals/deal-sheet-loading";
import { useFinish } from "@/lib/action-done";
import { useDiscardGuard } from "@/lib/use-discard-guard";

/** Adds someone else to a deal: the seller, the landlord, the developer, a partner broker. */
export default function DealPersonScreen() {
  const { dealId = "" } = useLocalSearchParams<{ dealId: string }>();
  const { company } = useActiveCompany();
  const query = useDeal(company.id, dealId);
  const [opened, setOpened] = useState<MobileDealDetail["deal"] | null>(null);
  if (!opened && query.data && canAddDealPerson(query.data.deal)) setOpened(query.data.deal);
  if (opened) return <Form companyId={company.id} deal={opened} />;
  return <DealSheetLoading title="Add Person" query={query} refused={query.data ? "No one else can be added to this deal." : null} />;
}

function Form({ companyId, deal }: { companyId: string; deal: MobileDealDetail["deal"] }) {
  const finish = useFinish();
  const change = useChangeDeal(companyId, deal.id);
  const [initial] = useState(() => newDealPerson(deal.type));
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<Partial<Record<keyof DealPersonValues, string>>>({});
  const [message, setMessage] = useState<string | null>(null);
  const guard = useDiscardGuard(JSON.stringify(values) !== JSON.stringify(initial), { title: "Discard this person?", message: "What you entered will not be saved." });
  const set = (next: Partial<DealPersonValues>) => {
    setValues(current => ({ ...current, ...next }));
    setErrors(current => ({ ...current, ...Object.fromEntries(Object.keys(next).map(field => [field, undefined])) }));
  };
  const text = (field: Exclude<keyof DealPersonValues, "role">) => ({ value: values[field], onChangeText: (value: string) => set({ [field]: value }), error: errors[field], editable: !change.isPending });

  function save() {
    if (change.isPending) return;
    const form = dealPersonBody(values);
    if (!form.ok) { setErrors(form.fieldErrors); setMessage(form.message); return; }
    setMessage(null);
    change.mutate({ path: "parties", body: form.body }, {
      onSuccess: () => { guard.leave(); finish("Person added", () => router.back()); },
      onError: failure => setMessage(failure instanceof ApiError ? failure.message : "The person could not be added. Try again."),
    });
  }

  return (
    <RichSheet title="Add Person" subtitle={`${deal.client} · ${deal.reference}`} onClose={() => router.back()} message={message} action={{ title: "Add Person", busyLabel: "Saving", busy: change.isPending, onPress: save }}>
      <Stack.Screen options={{ gestureEnabled: !guard.guarding }} />
      <FormCard symbol="people" title="Role">
        <View style={styles.choices} accessibilityRole="radiogroup">
          {DEAL_PARTY_ROLES.map(role => <FilterPill key={role} choice label={DEAL_PARTY_LABELS[role]} selected={values.role === role} onPress={() => set({ role })} />)}
        </View>
      </FormCard>
      <FormCard symbol="person" title="Details">
        <FieldBox label="Name *" {...text("name")} autoCapitalize="words" maxLength={160} />
        <FieldBox label="Company" {...text("company")} autoCapitalize="words" maxLength={160} />
        <FieldBox label="Phone" {...text("phone")} keyboardType="phone-pad" maxLength={32} />
        <FieldBox label="Email" {...text("email")} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} maxLength={254} />
      </FormCard>
    </RichSheet>
  );
}

const styles = StyleSheet.create({ choices: { flexDirection: "row", flexWrap: "wrap", gap: 8 } });
