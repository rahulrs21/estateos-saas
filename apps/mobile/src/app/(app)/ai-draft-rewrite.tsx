import { asLength, CONTENT_LENGTHS, LENGTH_LABELS, type ContentLength } from "@estateos/shared/content";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";

import { useContentStatus, useDraft, useWriteContent } from "@/api/ai-content";
import { ApiError } from "@/api/client";
import { ChoicePills, FieldBox, FormCard, SelectRow } from "@/components/ui/rich-form";
import { RichSheet } from "@/components/ui/rich-sheet";
import { DetailSkeleton } from "@/components/ui/skeleton";
import { Text } from "@/components/ui/text";
import { useToast } from "@/components/ui/toast";
import { WritingCard } from "@/features/ai-content/writing-card";
import { useActiveCompany } from "@/features/company/active-company";
import { useDiscardGuard } from "@/lib/use-discard-guard";

const close = () => router.back();
const LENGTHS = CONTENT_LENGTHS.map(value => ({ value, label: LENGTH_LABELS[value] }));

/** Has Claude write the draft again from the records as they are now, or add another version to compare. */
export default function RewriteDraftScreen() {
  const { draftId = "" } = useLocalSearchParams<{ draftId: string }>();
  const { company } = useActiveCompany();
  const toast = useToast();
  const detail = useDraft(company.id, draftId);
  const status = useContentStatus(company.id);
  const draft = detail.data?.draft;
  const [mode, setMode] = useState<"REGENERATE" | "ALTERNATIVE">("REGENERATE");
  const [length, setLength] = useState<ContentLength | null>(null);
  const [instructions, setInstructions] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const { progress, write, stop } = useWriteContent(company.id);
  const guard = useDiscardGuard(progress !== null, { title: "Stop writing this version?", message: "Nothing will be saved." });
  const off = status.data?.enabled === false;
  const failed = !draft && detail.isError ? (detail.error instanceof ApiError ? detail.error.message : "This draft did not load.") : null;

  const submit = async () => {
    if (!draft) return;
    setMessage(null);
    try {
      const saved = await write(draftId, {
        mode, expectedRevision: draft.revision, length: length ?? asLength(draft.settings.length),
        ...(instructions.trim() ? { customInstructions: instructions.trim() } : {}),
      });
      if (!saved) { setMessage("You stopped this version. Nothing was saved."); return; }
      guard.leave();
      toast(mode === "ALTERNATIVE" ? "Alternative added to the versions" : "New version saved");
      close();
    } catch (error) {
      setMessage(error instanceof ApiError ? error.message : "The version could not be written. Try again.");
    }
  };

  return (
    <>
      <Stack.Screen options={{ gestureEnabled: !guard.guarding }} />
      <RichSheet
        title="New Version"
        subtitle={draft?.title ?? " "}
        onClose={close}
        message={off ? status.data?.message ?? "AI is off for this workspace." : message ?? failed}
        action={draft && !progress ? { title: mode === "ALTERNATIVE" ? "Write Alternative" : "Rewrite Draft", disabled: off, onPress: () => { void submit(); } } : null}
      >
        {progress ? <WritingCard progress={progress} onStop={stop} /> : draft ? (
          <>
            <FormCard symbol="sparkles" title="What to Do">
              <SelectRow title="Rewrite the draft" subtitle="Replaces the current text" selected={mode === "REGENERATE"} onPress={() => setMode("REGENERATE")} />
              <SelectRow title="Write an alternative" subtitle="Adds a version to compare" selected={mode === "ALTERNATIVE"} onPress={() => setMode("ALTERNATIVE")} />
            </FormCard>
            <FormCard symbol="compose" title="How It Sounds">
              <ChoicePills label="Length" options={LENGTHS} value={length ?? asLength(draft.settings.length)} onChange={setLength} />
              <FieldBox
                label="Style instructions (optional)"
                placeholder="For example: shorter sentences"
                value={instructions}
                onChangeText={setInstructions}
                maxLength={status.data?.maxInstructionsChars ?? 1500}
                multiline
              />
            </FormCard>
            <Text variant="footnote" color="secondaryLabel">Uses your company&apos;s AI allowance. EstateOS reads the records again first. Earlier versions, with your edits, are kept.</Text>
          </>
        ) : failed ? null : <DetailSkeleton label="Loading the draft" />}
      </RichSheet>
    </>
  );
}
