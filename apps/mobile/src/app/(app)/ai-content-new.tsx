import {
  AUDIENCE_LABELS, CONTENT_AUDIENCES, CONTENT_CATALOG, CONTENT_LANGUAGES, CONTENT_LENGTHS, CONTENT_TONES, LANGUAGE_LABELS, LENGTH_LABELS, TONE_LABELS,
  chooseSource, firstPurpose, generateRequest, initialContentForm, usableTypes, type ContentForm, type ContentType, type SourceKind,
} from "@estateos/shared/content";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useRef, useState, type ComponentRef } from "react";
import { StyleSheet, View, type ScrollView } from "react-native";

import { useContentStatus, useContentTemplates, useSourceOption, useWriteContent } from "@/api/ai-content";
import { ApiError } from "@/api/client";
import { useActionSheet } from "@/components/ui/action-sheet";
import { FilterPill } from "@/components/ui/pill";
import { ChoiceBox, FieldBox, FormCard } from "@/components/ui/rich-form";
import { RichSheet } from "@/components/ui/rich-sheet";
import { Text } from "@/components/ui/text";
import { useToast } from "@/components/ui/toast";
import { SourceCard } from "@/features/ai-content/source-card";
import { WritingCard } from "@/features/ai-content/writing-card";
import { useActiveCompany } from "@/features/company/active-company";
import { useDiscardGuard } from "@/lib/use-discard-guard";

const SOURCE_KINDS: readonly SourceKind[] = ["property", "listing", "project", "lead"];

/**
 * A new draft, as in the web's Content Studio: what to write, which records to write from, and how it
 * should sound. Claude writes only after Write Draft; the draft is saved to edit, and nothing is sent.
 */
export default function NewContentScreen() {
  const params = useLocalSearchParams<{ type?: string; purpose?: string; kind?: string; id?: string }>();
  const { company } = useActiveCompany();
  const toast = useToast();
  const { show, sheet } = useActionSheet();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const status = useContentStatus(company.id);
  const hasInventory = status.data?.hasInventoryAccess ?? company.role !== "MANAGER";
  const types = usableTypes(hasInventory);
  const [form, setForm] = useState<ContentForm>(() => {
    const initial = initialContentForm(params);
    return usableTypes(company.role !== "MANAGER").includes(initial.type) ? initial : initialContentForm({ type: "WHATSAPP_MESSAGE" });
  });
  const [message, setMessage] = useState<string | null>(null);
  const { progress, write, stop } = useWriteContent(company.id);
  const templates = useContentTemplates(company.id, form.type).data?.templates.filter(item => !item.purpose || item.purpose === form.purpose) ?? [];

  // The record it was opened on, looked up with the member's own access and then chosen once.
  const kind = SOURCE_KINDS.find(item => item === params.kind) ?? "lead";
  const opened = useSourceOption(company.id, kind, params.id ?? "");
  const [placed, setPlaced] = useState(!params.id);
  if (!placed && opened.data) {
    setPlaced(true);
    setForm(chooseSource(form, kind, opened.data));
  }
  const unavailable = !placed && (opened.isError || opened.data === null);

  const guard = useDiscardGuard(progress !== null || form.instructions.trim() !== "", progress
    ? { title: "Stop writing this draft?", message: "Nothing will be saved." }
    : { title: "Discard this draft?", message: "What you entered will not be saved." });

  const set = (change: Partial<ContentForm>) => { setMessage(null); setForm(current => ({ ...current, ...change })); };
  const choose = <T extends string>(title: string, options: readonly T[], labels: Record<T, string>, pick: (value: T) => void) =>
    show({ title, actions: options.map(value => ({ label: labels[value], onPress: () => pick(value) })) });
  const changeType = (type: ContentType) => { if (type !== form.type) set({ type, purpose: firstPurpose(type), templateId: null }); };

  const fail = (reason: string) => {
    setMessage(reason);
    scroll.current?.scrollTo({ y: 0, animated: true });
  };
  const submit = async () => {
    const request = generateRequest(form, hasInventory);
    if (!request.ok) { fail(request.message); return; }
    setMessage(null);
    scroll.current?.scrollTo({ y: 0, animated: false });
    try {
      const draftId = await write(null, request.body);
      if (!draftId) { fail("You stopped this draft. Nothing was saved."); return; }
      guard.leave();
      toast("Draft saved");
      router.replace({ pathname: "/ai-draft/[draftId]", params: { draftId } });
    } catch (error) {
      fail(error instanceof ApiError ? error.message : "The draft could not be written. Try again.");
    }
  };

  const purposes = CONTENT_CATALOG[form.type].purposes;
  const off = status.data?.enabled === false;
  const maxInstructions = status.data?.maxInstructionsChars ?? 1500;
  const left = status.data?.usage;
  const template = templates.find(item => item.id === form.templateId);

  return (
    <>
      <Stack.Screen options={{ gestureEnabled: !guard.guarding }} />
      <RichSheet
        title="Write with AI"
        subtitle="Claude writes a draft from your records"
        onClose={() => router.back()}
        message={off ? status.data?.message ?? "AI is off for this workspace." : message}
        scrollRef={scroll}
        action={progress ? null : { title: "Write Draft", disabled: off || (!placed && !unavailable), onPress: () => { void submit(); } }}
      >
        {progress ? <WritingCard progress={progress} onStop={stop} /> : (
          <>
            <FormCard symbol="compose" title="What to Write" footer={CONTENT_CATALOG[form.type].description}>
              <View style={styles.wrap} accessibilityRole="radiogroup" accessibilityLabel="Content type">
                {types.map(type => <FilterPill key={type} choice label={CONTENT_CATALOG[type].label} selected={form.type === type} onPress={() => changeType(type)} />)}
              </View>
              {Object.keys(purposes).length > 1 ? (
                <ChoiceBox
                  label="Purpose"
                  value={purposes[form.purpose]?.label ?? ""}
                  onPress={() => show({ title: "Purpose", actions: Object.entries(purposes).map(([purpose, item]) => ({ label: item.label, onPress: () => set({ purpose, templateId: null }) })) })}
                />
              ) : null}
            </FormCard>

            <SourceCard
              key={`${form.type}-${form.purpose}`}
              companyId={company.id}
              form={form}
              hasInventory={hasInventory}
              loading={!placed && !unavailable}
              notice={unavailable ? "The record you came from is unavailable, so it was not chosen." : null}
              onChange={change => { setMessage(null); setForm(change); }}
            />

            <FormCard symbol="sparkles" title="How It Sounds">
              <ChoiceBox label="Language" value={LANGUAGE_LABELS[form.language]} onPress={() => choose("Language", CONTENT_LANGUAGES, LANGUAGE_LABELS, language => set({ language }))} />
              <ChoiceBox label="Tone" value={TONE_LABELS[form.tone]} onPress={() => choose("Tone", CONTENT_TONES, TONE_LABELS, tone => set({ tone }))} />
              <ChoiceBox label="Audience" value={AUDIENCE_LABELS[form.audience]} onPress={() => choose("Audience", CONTENT_AUDIENCES, AUDIENCE_LABELS, audience => set({ audience }))} />
              <ChoiceBox label="Length" value={LENGTH_LABELS[form.length]} onPress={() => choose("Length", CONTENT_LENGTHS, LENGTH_LABELS, length => set({ length }))} />
              {templates.length ? (
                <ChoiceBox
                  label="Company template"
                  value={template?.name ?? "None"}
                  onPress={() => show({ title: "Company template", actions: [{ label: "None", onPress: () => set({ templateId: null }) }, ...templates.map(item => ({ label: item.name, onPress: () => set({ templateId: item.id }) }))] })}
                />
              ) : null}
              <FieldBox
                label="Style instructions (optional)"
                placeholder="For example: mention the sea view first"
                value={form.instructions}
                onChangeText={instructions => set({ instructions })}
                maxLength={maxInstructions}
                multiline
              />
              <Text variant="footnote" color="secondaryLabel">These guide the style only. Claude cannot add facts that are not in your records.</Text>
            </FormCard>

            <Text variant="footnote" color="secondaryLabel">
              {`Uses your company's AI allowance.${left ? ` You have used ${left.user.used.toLocaleString("en-GB")} of ${left.user.limit.toLocaleString("en-GB")} requests this month.` : ""} The draft is saved for you to edit; nothing is sent or published.`}
            </Text>
          </>
        )}
      </RichSheet>
      {sheet}
    </>
  );
}

const styles = StyleSheet.create({ wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 } });
