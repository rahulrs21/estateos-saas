import type { MobileVideoCallDetail } from "@estateos/shared/mobile";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";

import { ApiError } from "@/api/client";
import { useVideoCallAction, useVideoCallDetail } from "@/api/video-calls";
import { FieldBox, FormCard } from "@/components/ui/rich-form";
import { RichSheet } from "@/components/ui/rich-sheet";
import { DetailSkeleton } from "@/components/ui/skeleton";
import { useActiveCompany } from "@/features/company/active-company";
import { useFinish } from "@/lib/action-done";
import { useDiscardGuard } from "@/lib/use-discard-guard";

/** What was said in a call, for the colleagues who may see it. */
export default function VideoCallNotesScreen() {
  const { callId = "" } = useLocalSearchParams<{ callId: string }>();
  const { company } = useActiveCompany();
  const detail = useVideoCallDetail(company.id, callId);
  // The form keeps the notes it opened with: the call refreshes by itself while someone types.
  const [opened, setOpened] = useState<MobileVideoCallDetail | null>(null);
  if (!opened && detail.data) setOpened(detail.data);
  if (opened) return <Form companyId={company.id} call={opened} />;
  return (
    <RichSheet title="Notes" subtitle=" " onClose={() => router.back()} message={detail.isError ? (detail.error instanceof ApiError ? detail.error.message : "This video call did not load.") : null}>
      {detail.isError ? null : <DetailSkeleton label="Loading the video call" />}
    </RichSheet>
  );
}

function Form({ companyId, call }: { companyId: string; call: MobileVideoCallDetail }) {
  const finish = useFinish();
  const action = useVideoCallAction(companyId, call.id);
  const [notes, setNotes] = useState(call.notes ?? "");
  const guard = useDiscardGuard(notes.trim() !== (call.notes ?? "").trim(), { title: "Discard your changes?", message: "The notes stay as they were." });
  function save() {
    if (action.isPending) return;
    action.mutate({ type: "notes", notes: notes.trim() || null }, { onSuccess: () => { guard.leave(); finish("Notes saved", () => router.back()); } });
  }
  return (
    <RichSheet
      title="Notes"
      subtitle={call.title}
      onClose={() => router.back()}
      message={action.error ? (action.error instanceof ApiError ? action.error.message : "The notes could not be saved. Try again.") : null}
      action={{ title: "Save", busyLabel: "Saving", busy: action.isPending, onPress: save }}
    >
      <Stack.Screen options={{ gestureEnabled: !guard.guarding }} />
      <FormCard symbol="doc" title="Notes" footer="Colleagues who can see this call can read them. Guests cannot.">
        <FieldBox label="What was discussed" value={notes} onChangeText={setNotes} placeholder="Needs, budget, what was agreed and what comes next" multiline maxLength={8000} editable={!action.isPending} />
      </FormCard>
    </RichSheet>
  );
}
