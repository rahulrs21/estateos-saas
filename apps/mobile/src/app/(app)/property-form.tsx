import {
  AREA_UNIT_OPTIONS, canManageInventory, EMIRATE_OPTIONS, FURNISHED_OPTIONS, initialPropertyValues, inventoryStatusChoices, MAP_DISPLAY_OPTIONS, MARKET_OPTIONS,
  OCCUPANCY_OPTIONS, optionLabel, PROPERTY_TYPE_OPTIONS, propertyBody, type PropertyFormField, type PropertyFormValues, type PropertyRecord,
} from "@estateos/shared/mobile";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useRef, useState, type ComponentRef } from "react";
import type { ScrollView } from "react-native";

import { ApiError } from "@/api/client";
import { useInventoryOptions, usePropertyRecord, useSaveProperty } from "@/api/inventory-forms";
import { useActionSheet } from "@/components/ui/action-sheet";
import { NoInternet, waitsForInternet } from "@/components/ui/offline";
import { ChoiceBox, ChoicePills, FieldBox, FormCard } from "@/components/ui/rich-form";
import { RichSheet } from "@/components/ui/rich-sheet";
import { DetailSkeleton } from "@/components/ui/skeleton";
import { useActiveCompany } from "@/features/company/active-company";
import { AgentChoice, PriceField } from "@/features/inventory/form-parts";
import { ProjectCard } from "@/features/inventory/project-card";
import { useFinish } from "@/lib/action-done";
import { useDiscardGuard } from "@/lib/use-discard-guard";

const close = () => router.back();

/** Adds a property, or edits one (`?propertyId=`), for owners and administrators as on the web. */
export default function PropertyFormScreen() {
  const { propertyId } = useLocalSearchParams<{ propertyId?: string }>();
  const { company } = useActiveCompany();
  const allowed = canManageInventory(company.role);
  const record = usePropertyRecord(company.id, propertyId ?? "", allowed);
  // The form keeps what it opened with, so a refresh never replaces what someone is typing.
  const [opened, setOpened] = useState<PropertyRecord | null>(null);
  if (!opened && propertyId && record.data && !record.isFetching) setOpened(record.data);
  const title = propertyId ? "Edit Property" : "New Property";
  if (!allowed) return <RichSheet title={title} subtitle=" " onClose={close} message="Only owners and administrators can add or edit properties."><></></RichSheet>;
  if (!propertyId || opened) return <Form companyId={company.id} role={company.role} record={opened} title={title} />;
  const message = record.isError ? (record.error instanceof ApiError ? record.error.message : "This property did not load.") : null;
  return (
    <RichSheet title={title} subtitle=" " onClose={close} message={message} action={message ? { title: "Try Again", busy: record.isFetching, onPress: () => { void record.refetch(); } } : null}>
      {message ? null : waitsForInternet(record) ? <NoInternet onRetry={() => { void record.refetch(); }} /> : <DetailSkeleton label="Loading the property" />}
    </RichSheet>
  );
}

function Form({ companyId, role, record, title }: { companyId: string; role: string; record: PropertyRecord | null; title: string }) {
  const finish = useFinish();
  const { show, sheet } = useActionSheet();
  const save = useSaveProperty(companyId);
  const options = useInventoryOptions(companyId);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const [initial] = useState(() => initialPropertyValues(record));
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<Partial<Record<PropertyFormField, string>>>({});
  const [message, setMessage] = useState<string | null>(null);
  const guard = useDiscardGuard(JSON.stringify(values) !== JSON.stringify(initial), { title: record ? "Discard your changes?" : "Discard this property?", message: "What you entered will not be saved." });
  const busy = save.isPending;

  const change = (next: Partial<PropertyFormValues>) => {
    if (busy) return;
    setValues(current => ({ ...current, ...next }));
    const fields = Object.keys(next) as PropertyFormField[];
    if (fields.some(field => errors[field])) setErrors(current => ({ ...current, ...Object.fromEntries(fields.map(field => [field, undefined])) }));
  };
  type TextField = { [K in PropertyFormField]: PropertyFormValues[K] extends string ? K : never }[PropertyFormField];
  const text = (field: TextField) => ({ value: values[field], onChangeText: (value: string) => change({ [field]: value }), error: errors[field], editable: !busy });
  const choice = (label: string, field: TextField, list: readonly { value: string; label: string }[]) => (
    <ChoiceBox
      label={label}
      value={optionLabel(list, values[field])}
      onPress={() => { if (!busy) show({ title: label, actions: list.map(option => ({ label: option.label, selected: option.value === values[field], onPress: () => change({ [field]: option.value }) })) }); }}
    />
  );

  const fail = (reason: string) => {
    setMessage(reason);
    scroll.current?.scrollTo({ y: 0, animated: true });
  };
  const submit = () => {
    if (busy) return;
    const form = propertyBody(values);
    if (!form.ok) { setErrors(form.fieldErrors); fail(form.message); return; }
    setErrors({});
    setMessage(null);
    save.mutate({ opened: record, body: form.body }, {
      onSuccess: saved => {
        guard.leave();
        finish(!record ? "Property added" : saved.changed ? "Property updated" : "Nothing to change", () => {
          router.back();
          // The new property's page is where photos and listings are added.
          if (!record) router.push({ pathname: "/property/[propertyId]", params: { propertyId: saved.id } });
        });
      },
      onError: error => fail(error instanceof ApiError ? error.message : "The property could not be saved. Try again."),
    });
  };

  return (
    <RichSheet
      title={title}
      subtitle={record?.propertyReference ?? "Added to your company's inventory"}
      onClose={close}
      message={message}
      scrollRef={scroll}
      action={{ title: record ? "Save Changes" : "Add Property", busyLabel: "Saving", busy, onPress: submit }}
    >
      {/* Unsaved work cannot be swiped away: the discard question asks first. */}
      <Stack.Screen options={{ title, gestureEnabled: !guard.guarding }} />
      <FormCard symbol="doc" title="Price and Status" footer={record ? "Listings keep their own asking price and status." : "Fields marked * are required. Add photos and listings after saving."}>
        <FieldBox label="Reference *" {...text("reference")} autoCapitalize="characters" autoCorrect={false} maxLength={80} />
        <PriceField label="Reference price (AED)" {...text("price")} />
        {choice("Status", "status", inventoryStatusChoices(record?.inventoryStatus ?? null))}
        {choice("Occupancy", "occupancy", OCCUPANCY_OPTIONS)}
        <AgentChoice label="Assigned agent" role={role} value={values.agent} options={options} disabled={busy} show={show} onChange={agent => change({ agent })} />
      </FormCard>
      <FormCard symbol="houseBig" title="Details">
        {choice("Property type", "propertyType", PROPERTY_TYPE_OPTIONS)}
        <ChoicePills label="Market" options={MARKET_OPTIONS} value={values.marketType} onChange={marketType => change({ marketType })} />
        <FieldBox label="Unit number" {...text("unitNumber")} autoCapitalize="characters" autoCorrect={false} maxLength={80} />
        <FieldBox label="Bedrooms" {...text("bedrooms")} keyboardType="number-pad" maxLength={3} placeholder="0 for a studio" />
        <FieldBox label="Bathrooms" {...text("bathrooms")} keyboardType="decimal-pad" maxLength={5} />
        <ChoicePills label="Area unit" options={AREA_UNIT_OPTIONS} value={values.areaUnit} onChange={areaUnit => change({ areaUnit })} />
        <FieldBox label="Built-up area" {...text("builtUpArea")} keyboardType="decimal-pad" maxLength={14} />
        <FieldBox label="Plot area" {...text("plotArea")} keyboardType="decimal-pad" maxLength={14} />
        <FieldBox label="Floor" {...text("floorNumber")} keyboardType="number-pad" maxLength={3} />
        <FieldBox label="Parking spaces" {...text("parkingSpaces")} keyboardType="number-pad" maxLength={4} />
        {choice("Furnishing", "furnished", FURNISHED_OPTIONS)}
        <FieldBox label="View" {...text("view")} autoCapitalize="sentences" maxLength={120} placeholder="Sea, park, skyline" />
      </FormCard>
      <ProjectCard companyId={companyId} project={values.project} building={values.building} disabled={busy} show={show} onChange={(project, building) => change({ project, building })} />
      <FormCard symbol="map" title="Location" footer="The pin on the map is placed on the EstateOS website. Changing the address here does not move it.">
        {choice("Emirate", "emirate", EMIRATE_OPTIONS)}
        <FieldBox label="City" {...text("city")} autoCapitalize="words" maxLength={120} />
        <FieldBox label="Community" {...text("community")} autoCapitalize="words" maxLength={160} />
        <FieldBox label="Area" {...text("area")} autoCapitalize="words" maxLength={160} />
        <FieldBox label="Address" {...text("address")} multiline maxLength={1000} />
        {choice("Shown on maps as", "mapDisplay", MAP_DISPLAY_OPTIONS)}
      </FormCard>
      <FormCard symbol="shield" title="Mandate and Notes" footer="For your company only. Amenities and features are edited on the EstateOS website.">
        <FieldBox label="Ownership reference" {...text("ownershipReference")} autoCorrect={false} maxLength={160} />
        <FieldBox label="Mandate reference" {...text("mandateReference")} autoCorrect={false} maxLength={160} />
        <FieldBox label="Internal notes" {...text("internalNotes")} multiline maxLength={4000} />
      </FormCard>
      {sheet}
    </RichSheet>
  );
}
