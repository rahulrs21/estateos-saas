import { DEAL_NOTE_MAX } from "@estateos/shared/mobile";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";

import { ApiError } from "@/api/client";
import { useChangeDeal } from "@/api/deals";
import { FieldBox, FormCard } from "@/components/ui/rich-form";
import { RichSheet } from "@/components/ui/rich-sheet";
import { useActiveCompany } from "@/features/company/active-company";
import { useFinish } from "@/lib/action-done";
import { useDiscardGuard } from "@/lib/use-discard-guard";

/** A note in the deal's history, seen by everyone who can open the deal. */
export default function DealNoteScreen() {
  const { dealId = "" } = useLocalSearchParams<{ dealId: string }>();
  const { company } = useActiveCompany();
  const finish = useFinish();
  const change = useChangeDeal(company.id, dealId);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const guard = useDiscardGuard(note.trim() !== "", { title: "Discard this note?", message: "What you wrote will not be saved." });
  function save() {
    if (change.isPending || !note.trim()) return;
    setError(null);
    change.mutate({ path: "notes", body: { note: note.trim() } }, {
      onSuccess: () => { guard.leave(); finish("Note added", () => router.back()); },
      onError: failure => setError(failure instanceof ApiError ? failure.message : "The note could not be saved. Try again."),
    });
  }
  return (
    <RichSheet title="Add Note" subtitle="Kept in the deal's history" onClose={() => router.back()} message={error} action={{ title: "Save Note", busyLabel: "Saving", busy: change.isPending, disabled: !note.trim(), onPress: save }}>
      <Stack.Screen options={{ gestureEnabled: !guard.guarding }} />
      <FormCard symbol="doc" title="Note" footer="Everyone who can open this deal sees it.">
        <FieldBox label="What happened" value={note} onChangeText={setNote} multiline autoFocus maxLength={DEAL_NOTE_MAX} editable={!change.isPending} />
      </FormCard>
    </RichSheet>
  );
}
