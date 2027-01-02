import { customerOf, MEETING_NOTES_MAX, type MobileMeetingDetail } from "@estateos/shared/mobile";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";

import { ApiError } from "@/api/client";
import { useMeeting, useMeetingStatus } from "@/api/meetings";
import { FieldBox, FormCard } from "@/components/ui/rich-form";
import { RichSheet } from "@/components/ui/rich-sheet";
import { DetailSkeleton } from "@/components/ui/skeleton";
import { useActiveCompany } from "@/features/company/active-company";
import { useFinish } from "@/lib/action-done";
import { useDiscardGuard } from "@/lib/use-discard-guard";

/** The meeting took place: what was discussed, and it is done. */
export default function MeetingHeldScreen() {
  const { meetingId = "" } = useLocalSearchParams<{ meetingId: string }>();
  const { company } = useActiveCompany();
  const detail = useMeeting(company.id, meetingId);
  const [opened, setOpened] = useState<MobileMeetingDetail | null>(null);
  if (!opened && detail.data) setOpened(detail.data);
  if (opened) return <Form companyId={company.id} meetingId={meetingId} meeting={opened} />;
  return (
    <RichSheet title="Mark as Held" subtitle=" " onClose={() => router.back()} message={detail.isError ? (detail.error instanceof ApiError ? detail.error.message : "This meeting did not load.") : null}>
      {detail.isError ? null : <DetailSkeleton label="Loading the meeting" />}
    </RichSheet>
  );
}

function Form({ companyId, meetingId, meeting }: { companyId: string; meetingId: string; meeting: MobileMeetingDetail }) {
  const finish = useFinish();
  const status = useMeetingStatus(companyId, meetingId);
  const [notes, setNotes] = useState(meeting.notes ?? "");
  const [error, setError] = useState<string | null>(null);
  const guard = useDiscardGuard(notes.trim() !== (meeting.notes ?? "").trim(), { title: "Discard these notes?", message: "The meeting stays as planned." });

  function save() {
    if (status.isPending) return;
    setError(null);
    status.mutate({ expectedRevision: meeting.revision, status: "COMPLETED", notes: notes.trim() || null }, {
      onSuccess: () => { guard.leave(); finish("Meeting marked as held", () => router.back()); },
      onError: failure => setError(failure instanceof ApiError ? failure.message : "The meeting could not be saved. Try again."),
    });
  }

  return (
    <RichSheet
      title="Mark as Held"
      subtitle={[customerOf(meeting), meeting.title].filter(Boolean).join(" · ")}
      onClose={() => router.back()}
      message={error}
      action={{ title: "Mark as Held", busyLabel: "Saving", busy: status.isPending, onPress: save }}
    >
      <Stack.Screen options={{ gestureEnabled: !guard.guarding }} />
      <FormCard symbol="doc" title="Notes" footer="Notes stay inside your company and cannot be changed after you save.">
        <FieldBox label="What was discussed" value={notes} onChangeText={setNotes} placeholder="Needs, budget, what was agreed and what comes next" multiline maxLength={MEETING_NOTES_MAX} editable={!status.isPending} autoFocus />
      </FormCard>
    </RichSheet>
  );
}
