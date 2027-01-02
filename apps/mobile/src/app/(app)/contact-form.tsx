import { canEditContacts, contactFormRequest, initialContactValues, type ContactFormField, type MobileContact } from "@estateos/shared/mobile";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useRef, useState, type ComponentRef } from "react";
import type { ScrollView } from "react-native";

import { ApiError } from "@/api/client";
import { useContact, useSaveContact } from "@/api/contacts";
import { useActionSheet } from "@/components/ui/action-sheet";
import { ChoiceBox, FieldBox, FormCard } from "@/components/ui/rich-form";
import { RichSheet } from "@/components/ui/rich-sheet";
import { DetailSkeleton } from "@/components/ui/skeleton";
import { useActiveCompany } from "@/features/company/active-company";
import { LANGUAGES, languageName } from "@/features/leads/lead-detail-model";
import { useFinish } from "@/lib/action-done";
import { useDiscardGuard } from "@/lib/use-discard-guard";

const close = () => router.back();

/** Adds a contact, or edits one (`?contactId=`), for owners and administrators as on the web. */
export default function ContactFormScreen() {
  const { contactId } = useLocalSearchParams<{ contactId?: string }>();
  const { company } = useActiveCompany();
  const detail = useContact(company.id, contactId ?? "");
  // The form keeps what it opened with, so a refresh never replaces what someone is typing.
  const [opened, setOpened] = useState<MobileContact | null>(null);
  if (!opened && contactId && detail.data) setOpened(detail.data.contact);
  const title = contactId ? "Edit Contact" : "New Contact";
  if (!canEditContacts(company.role)) return <RichSheet title={title} subtitle=" " onClose={close} message="Only owners and administrators can add or edit contacts."><></></RichSheet>;
  if (!contactId || opened) return <Form companyId={company.id} contact={opened} title={title} />;
  const message = detail.isError ? (detail.error instanceof ApiError ? detail.error.message : "This contact did not load.") : null;
  return <RichSheet title={title} subtitle=" " onClose={close} message={message}>{message ? null : <DetailSkeleton label="Loading the contact" />}</RichSheet>;
}

function Form({ companyId, contact, title }: { companyId: string; contact: MobileContact | null; title: string }) {
  const finish = useFinish();
  const { show, sheet } = useActionSheet();
  const save = useSaveContact(companyId);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const [initial] = useState(() => initialContactValues(contact));
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<Partial<Record<ContactFormField, string>>>({});
  const [message, setMessage] = useState<string | null>(null);
  const guard = useDiscardGuard(JSON.stringify(values) !== JSON.stringify(initial), { title: contact ? "Discard your changes?" : "Discard this contact?", message: "What you entered will not be saved." });

  const set = (field: ContactFormField) => (value: string) => {
    setValues(current => ({ ...current, [field]: value }));
    if (errors[field]) setErrors(current => ({ ...current, [field]: undefined }));
  };
  const text = (field: ContactFormField) => ({ value: values[field], onChangeText: set(field), error: errors[field], editable: !save.isPending });
  // A language the team typed on the web stays in the list as it was written.
  const languages = LANGUAGES[initial.language.toLowerCase()] ? Object.entries(LANGUAGES) : [[initial.language, initial.language] as const, ...Object.entries(LANGUAGES)];

  function fail(reason: string) {
    setMessage(reason);
    scroll.current?.scrollTo({ y: 0, animated: true });
  }
  function submit() {
    if (save.isPending) return;
    const request = contactFormRequest(values, contact?.id ?? null);
    if (!request.ok) { setErrors(request.fieldErrors); fail(request.message); return; }
    setErrors({});
    setMessage(null);
    save.mutate(request, {
      onSuccess: saved => {
        guard.leave();
        const done = contact ? "Contact updated" : "Contact added";
        const { contactId } = saved;
        finish(saved.notice ? `${done}. ${saved.notice}` : done, () => {
          router.back();
          if (!contact && contactId) router.push({ pathname: "/contact/[contactId]", params: { contactId } });
        });
      },
      onError: error => fail(error instanceof ApiError ? error.message : "The contact could not be saved. Try again."),
    });
  }

  return (
    <RichSheet
      title={title}
      subtitle={contact?.name ?? "Someone your company works with"}
      onClose={close}
      message={message}
      scrollRef={scroll}
      action={{ title: contact ? "Save Changes" : "Add Contact", busyLabel: "Saving", busy: save.isPending, onPress: submit }}
    >
      {/* Unsaved work cannot be swiped away: the discard question asks first. */}
      <Stack.Screen options={{ title, gestureEnabled: !guard.guarding }} />
      <FormCard symbol="person" title="Contact" footer={contact ? "The customer details on this contact's leads change too." : "Contact details stay within your company. Fields marked * are required."}>
        <FieldBox label="Full name *" {...text("fullName")} autoComplete="name" textContentType="name" autoCapitalize="words" maxLength={160} />
        <FieldBox label="Phone" {...text("phone")} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" maxLength={32} placeholder="+971 50 123 4567" />
        <FieldBox label="Email" {...text("email")} keyboardType="email-address" autoComplete="email" textContentType="emailAddress" autoCapitalize="none" autoCorrect={false} maxLength={254} placeholder="name@example.com" />
        <FieldBox label="Other phone" {...text("alternatePhone")} keyboardType="phone-pad" maxLength={32} />
      </FormCard>
      <FormCard symbol="doc" title="About">
        <FieldBox label="Nationality" {...text("nationality")} autoCapitalize="words" maxLength={80} />
        <ChoiceBox
          label="Preferred language"
          value={languageName(values.language) ?? "Choose"}
          onPress={() => {
            if (save.isPending) return;
            show({ title: "Preferred language", actions: languages.map(([code, name]) => ({ label: name, selected: code === values.language.toLowerCase(), onPress: () => set("language")(code) })) });
          }}
        />
        <FieldBox label="Notes" {...text("notes")} multiline maxLength={4000} placeholder="Preferences, best time to call" />
      </FormCard>
      {sheet}
    </RichSheet>
  );
}
