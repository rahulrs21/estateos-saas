import {
  canAddListing, canEditListing, initialListingValues, LISTING_STATUS_LABELS, listingBody, MARKET_OPTIONS, optionLabel, PUBLICATION_OPTIONS, PURPOSE_OPTIONS, RENTAL_PERIOD_OPTIONS,
  type ListingFormField, type ListingFormValues, type ListingRecord, type Picked,
} from "@estateos/shared/mobile";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useRef, useState, type ComponentRef } from "react";
import type { ScrollView } from "react-native";

import { ApiError } from "@/api/client";
import { useInventoryOptions, useListingRecord, usePropertyRecord, useSaveListing } from "@/api/inventory-forms";
import { useActionSheet } from "@/components/ui/action-sheet";
import { NoInternet, waitsForInternet } from "@/components/ui/offline";
import { ChoiceBox, ChoicePills, FieldBox, FormCard } from "@/components/ui/rich-form";
import { RichSheet } from "@/components/ui/rich-sheet";
import { DetailSkeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { useActiveCompany } from "@/features/company/active-company";
import { AgentChoice, PriceField } from "@/features/inventory/form-parts";
import { useDiscardGuard } from "@/lib/use-discard-guard";

const close = () => router.back();

/** What the form opened with: a saved listing, or the start of a new one. */
interface Opened { record: ListingRecord | null; propertyId: string; values: ListingFormValues }

/**
 * Adds a listing to a property (`?propertyId=&title=`), or edits one (`?listingId=`). Owners and
 * administrators work with every listing; agents with their own, until it is approved.
 */
export default function ListingFormScreen() {
  const { propertyId = "", listingId, title: propertyTitle = "" } = useLocalSearchParams<{ propertyId?: string; listingId?: string; title?: string }>();
  const { company } = useActiveCompany();
  const allowed = canAddListing(company.role);
  const isAgent = company.role === "AGENT";
  const listing = useListingRecord(company.id, listingId ?? "", allowed);
  const property = usePropertyRecord(company.id, propertyId, allowed && !listingId);
  const options = useInventoryOptions(company.id, allowed);
  // The form keeps what it opened with, so a refresh never replaces what someone is typing.
  const [opened, setOpened] = useState<Opened | null>(null);
  if (!opened && listingId && listing.data && !listing.isFetching) {
    setOpened({ record: listing.data, propertyId: listing.data.propertyId, values: initialListingValues(listing.data, null) });
  }
  // A new listing needs to know who the member is: an agent's is assigned to them.
  if (!opened && !listingId && property.data && !property.isFetching && (options.data || !isAgent)) {
    const { data } = property;
    const agent: Picked | null = isAgent
      ? { id: options.data!.membershipId, name: "You" }
      : data.assignedMembershipId ? { id: data.assignedMembershipId, name: data.assignedMembership?.userProfile?.displayName.trim() || data.assignedMembership?.email || "Assigned agent" } : null;
    setOpened({ record: null, propertyId: data.id, values: initialListingValues(null, { title: propertyTitle, marketType: data.marketType, price: data.referencePriceMinor ?? null, agent }) });
  }

  const title = listingId ? "Edit Listing" : "New Listing";
  if (!allowed) return <RichSheet title={title} subtitle=" " onClose={close} message="Managers cannot add or edit listings."><></></RichSheet>;
  if (opened?.record && !canEditListing(company.role, opened.record.listingStatus)) {
    return <RichSheet title={title} subtitle={opened.record.listingReference} onClose={close} message="This listing is past review, so only an owner or administrator can change it."><></></RichSheet>;
  }
  if (opened) return <Form companyId={company.id} role={company.role} opened={opened} title={title} options={options} />;
  const waiting = [listingId ? listing : property, ...(isAgent && !listingId ? [options] : [])];
  const failed = waiting.find(query => query.isError);
  const retry = () => waiting.forEach(query => { if (query.isError || query.fetchStatus === "paused") void query.refetch(); });
  const message = failed ? (failed.error instanceof ApiError ? failed.error.message : "This did not load.") : null;
  return (
    <RichSheet title={title} subtitle=" " onClose={close} message={message} action={message ? { title: "Try Again", busy: waiting.some(query => query.isFetching), onPress: retry } : null}>
      {message ? null : waiting.some(waitsForInternet) ? <NoInternet onRetry={retry} /> : <DetailSkeleton label="Loading the listing" />}
    </RichSheet>
  );
}

function Form({ companyId, role, opened, title, options }: { companyId: string; role: string; opened: Opened; title: string; options: ReturnType<typeof useInventoryOptions> }) {
  const toast = useToast();
  const { show, sheet } = useActionSheet();
  const save = useSaveListing(companyId);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const { record, values: initial } = opened;
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<Partial<Record<ListingFormField, string>>>({});
  const [message, setMessage] = useState<string | null>(null);
  const guard = useDiscardGuard(JSON.stringify(values) !== JSON.stringify(initial), { title: record ? "Discard your changes?" : "Discard this listing?", message: "What you entered will not be saved." });
  const busy = save.isPending;

  const change = (next: Partial<ListingFormValues>) => {
    if (busy) return;
    setValues(current => ({ ...current, ...next }));
    const fields = Object.keys(next) as ListingFormField[];
    if (fields.some(field => errors[field])) setErrors(current => ({ ...current, ...Object.fromEntries(fields.map(field => [field, undefined])) }));
  };
  type TextField = { [K in ListingFormField]: ListingFormValues[K] extends string ? K : never }[ListingFormField];
  const text = (field: TextField) => ({ value: values[field], onChangeText: (value: string) => change({ [field]: value }), error: errors[field], editable: !busy });

  const fail = (reason: string) => {
    setMessage(reason);
    scroll.current?.scrollTo({ y: 0, animated: true });
  };
  const submit = () => {
    if (busy) return;
    const form = listingBody(values);
    if (!form.ok) { setErrors(form.fieldErrors); fail(form.message); return; }
    setErrors({});
    setMessage(null);
    save.mutate({ opened: record, propertyId: opened.propertyId, body: form.body }, {
      onSuccess: saved => {
        guard.leave();
        toast(!record ? "Listing added as a draft" : saved.changed ? "Listing updated" : "Nothing to change");
        router.back();
      },
      onError: error => fail(error instanceof ApiError ? error.message : "The listing could not be saved. Try again."),
    });
  };

  return (
    <RichSheet
      title={title}
      subtitle={record ? `${record.listingReference} · ${LISTING_STATUS_LABELS[record.listingStatus]}` : "Starts as a draft"}
      onClose={close}
      message={message}
      scrollRef={scroll}
      action={{ title: record ? "Save Changes" : "Add Listing", busyLabel: "Saving", busy, onPress: submit }}
    >
      {/* Unsaved work cannot be swiped away: the discard question asks first. */}
      <Stack.Screen options={{ title, gestureEnabled: !guard.guarding }} />
      <FormCard symbol="doc" title="Listing" footer="Saving never publishes to a property portal. Fields marked * are required.">
        <FieldBox label="Reference *" {...text("reference")} autoCapitalize="characters" autoCorrect={false} maxLength={80} />
        <FieldBox label="Title *" {...text("title")} wraps autoCapitalize="sentences" maxLength={180} />
        <ChoicePills label="Purpose" options={PURPOSE_OPTIONS} value={values.purpose} onChange={purpose => change({ purpose })} />
        <PriceField label={values.purpose === "RENT" ? "Rent (AED) *" : "Asking price (AED) *"} {...text("price")} />
        {values.purpose === "RENT" ? <ChoicePills label="Rental period" options={RENTAL_PERIOD_OPTIONS} value={values.rentalPeriod} onChange={rentalPeriod => change({ rentalPeriod })} /> : null}
        <ChoicePills label="Market" options={MARKET_OPTIONS} value={values.marketType} onChange={marketType => change({ marketType })} />
        <AgentChoice label="Assigned agent" role={role} value={values.agent} options={options} disabled={busy} show={show} onChange={agent => change({ agent })} />
      </FormCard>
      <FormCard symbol="compose" title="Description">
        <FieldBox label="Description" {...text("description")} multiline autoCapitalize="sentences" maxLength={4000} />
      </FormCard>
      <FormCard symbol="shield" title="Advertising Permit" footer="For your records. EstateOS does not check permits.">
        <FieldBox label="Permit number" {...text("permitNumber")} autoCapitalize="characters" autoCorrect={false} maxLength={120} />
        <FieldBox label="Expires on" {...text("permitExpiry")} placeholder="2027-03-31" keyboardType="numbers-and-punctuation" autoCorrect={false} maxLength={10} />
        <FieldBox label="Verification link" {...text("permitUrl")} placeholder="https://" keyboardType="url" autoCapitalize="none" autoCorrect={false} maxLength={2048} />
        <ChoiceBox
          label="Ready to publish"
          value={optionLabel(PUBLICATION_OPTIONS, values.publication)}
          onPress={() => { if (!busy) show({ title: "Ready to publish", actions: PUBLICATION_OPTIONS.map(option => ({ label: option.label, selected: option.value === values.publication, onPress: () => change({ publication: option.value }) })) }); }}
        />
      </FormCard>
      {sheet}
    </RichSheet>
  );
}
