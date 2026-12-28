import { applyFields, CONTENT_CATALOG, draftFields, fieldProblem, type AdLengths, type ContentLocale, type DraftDetail, type DraftField } from "@estateos/shared/content";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useRef, useState, type ComponentRef } from "react";
import type { ScrollView } from "react-native";

import { useChangeDraft, useContentStatus, useDraft } from "@/api/ai-content";
import { ApiError } from "@/api/client";
import { FieldBox, FormCard } from "@/components/ui/rich-form";
import { RichSheet } from "@/components/ui/rich-sheet";
import { DetailSkeleton } from "@/components/ui/skeleton";
import { Text } from "@/components/ui/text";
import { useToast } from "@/components/ui/toast";
import { useActiveCompany } from "@/features/company/active-company";
import { useDiscardGuard } from "@/lib/use-discard-guard";

const close = () => router.back();
const TITLE = "Edit Draft";

/** Edits the title and the texts of one language. Saving runs the server's checks again. */
export default function EditDraftScreen() {
  const { draftId = "", locale } = useLocalSearchParams<{ draftId: string; locale?: string }>();
  const { company } = useActiveCompany();
  const detail = useDraft(company.id, draftId);
  const status = useContentStatus(company.id);
  // The form keeps what it opened with, so a refresh never replaces what someone is typing.
  const [opened, setOpened] = useState<DraftDetail | null>(null);
  if (!opened && detail.data && !detail.isFetching && !status.isPending) setOpened(detail.data.draft);
  if (opened) {
    const platform = opened.contentType === "ADVERTISING" ? status.data?.adLimits?.[opened.purpose] ?? null : null;
    return <Form companyId={company.id} draft={opened} locale={locale === "ar" ? "ar" : "en"} platform={platform} />;
  }
  const message = detail.isError ? (detail.error instanceof ApiError ? detail.error.message : "This draft did not load.") : null;
  return <RichSheet title={TITLE} subtitle=" " onClose={close} message={message}>{message ? null : <DetailSkeleton label="Loading the draft" />}</RichSheet>;
}

const limitText = ({ limit, kind }: DraftField) => (limit ? `${limit.kind === "hard" ? "Limit" : "Recommended"}: ${limit.max} characters${kind === "list" ? " a line" : ""}` : null);

function Form({ companyId, draft, locale, platform }: { companyId: string; draft: DraftDetail; locale: ContentLocale; platform: AdLengths | null }) {
  const toast = useToast();
  const save = useChangeDraft(companyId, draft.id);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const content = draft.contentData.content[locale] ?? {};
  const [fields] = useState(() => draftFields(draft.contentType, content, platform));
  const [title, setTitle] = useState(draft.title);
  const [changes, setChanges] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const edited = fields.filter(field => changes[field.key] !== undefined && changes[field.key] !== field.value);
  const dirty = edited.length > 0 || title !== draft.title;
  const guard = useDiscardGuard(dirty, { title: "Discard your changes?", message: "What you changed will not be saved." });

  const fail = (reason: string) => {
    setMessage(reason);
    scroll.current?.scrollTo({ y: 0, animated: true });
  };
  const submit = () => {
    if (save.isPending) return;
    if (!title.trim()) { fail("Give the draft a title."); return; }
    if (edited.some(field => fieldProblem(field, changes[field.key]!))) { fail("Some text is too long. It is marked below."); return; }
    setMessage(null);
    const next = applyFields(content, edited.map(field => ({ field, value: changes[field.key]! })));
    save.mutate({ action: "save", expectedRevision: draft.revision, title: title.trim(), content: { ...draft.contentData.content, [locale]: next } }, {
      onSuccess: () => { guard.leave(); toast("Draft saved"); close(); },
      onError: error => fail(error instanceof ApiError ? error.message : "The draft could not be saved. Try again."),
    });
  };

  const box = (field: DraftField) => {
    const value = changes[field.key] ?? field.value;
    const hint = [field.kind === "list" ? "One on each line." : null, limitText(field)].filter(Boolean).join(" ");
    return (
      <FieldBox
        key={field.key}
        label={hint ? `${field.label}. ${hint}` : field.label}
        value={value}
        onChangeText={text => setChanges(current => ({ ...current, [field.key]: text }))}
        error={value === field.value ? null : fieldProblem(field, value)}
        maxLength={field.kind === "list" ? undefined : field.max}
        multiline={field.kind !== "line"}
        wraps={field.kind === "line"}
        editable={!save.isPending}
        textAlign={locale === "ar" ? "right" : "left"}
      />
    );
  };
  const groups = [...new Set(fields.map(field => field.group))];

  return (
    <>
      <Stack.Screen options={{ gestureEnabled: !guard.guarding }} />
      <RichSheet
        title={TITLE}
        subtitle={`${CONTENT_CATALOG[draft.contentType].label}, ${locale === "ar" ? "Arabic" : "English"}`}
        onClose={close}
        message={message}
        scrollRef={scroll}
        action={{ title: "Save", busyLabel: "Saving", busy: save.isPending, disabled: !dirty, onPress: submit }}
      >
        {draft.status === "APPROVED" ? <Text variant="footnote" color="secondaryLabel">This draft is approved. Saving a change sends it back to Draft for another approval.</Text> : null}
        <FormCard symbol="doc" title="Title" footer="Only your team sees this.">
          <FieldBox label="Draft title" value={title} onChangeText={setTitle} maxLength={200} wraps editable={!save.isPending} />
        </FormCard>
        {groups.map(group => (
          <FormCard key={group ?? "own"} symbol="compose" title={group ?? "Text"}>{fields.filter(field => field.group === group).map(box)}</FormCard>
        ))}
      </RichSheet>
    </>
  );
}
