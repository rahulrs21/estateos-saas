import { deletePaperBody, paperNotNeededBody, type MobileDealFile, type MobileDealPaper } from "@estateos/shared/mobile";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";

import { ApiError } from "@/api/client";
import { useChangeDeal, useDeal } from "@/api/deals";
import { FieldBox, FormCard } from "@/components/ui/rich-form";
import { RichSheet } from "@/components/ui/rich-sheet";
import { useActiveCompany } from "@/features/company/active-company";
import { DealSheetLoading } from "@/features/deals/deal-sheet-loading";
import { useFinish } from "@/lib/action-done";
import { useDiscardGuard } from "@/lib/use-discard-guard";

type Subject = { kind: "NOT_NEEDED"; paper: MobileDealPaper } | { kind: "DELETE"; file: MobileDealFile };

/** The two decisions about papers that need a reason: one is not needed, or a file is deleted for good. */
export default function DealPaperReasonScreen() {
  const { dealId = "", item = "", fileId = "" } = useLocalSearchParams<{ dealId: string; item?: string; fileId?: string }>();
  const { company } = useActiveCompany();
  const query = useDeal(company.id, dealId);
  const [opened, setOpened] = useState<Subject | null>(null);
  const documents = query.data?.documents;
  if (!opened && query.data && documents) {
    const paper = documents.canOpen && item ? documents.items.find(row => row.item === item && row.state === "MISSING") : undefined;
    const file = query.data.administers && fileId ? [...documents.removed, ...documents.unfinished].find(row => row.id === fileId) : undefined;
    if (paper) setOpened({ kind: "NOT_NEEDED", paper });
    else if (file) setOpened({ kind: "DELETE", file });
  }
  if (!opened) return <DealSheetLoading title={fileId ? "Delete for Good" : "Not Needed"} query={query} refused={query.data ? "This document has changed since. Go back and check the list." : null} />;
  return <Form companyId={company.id} dealId={dealId} subject={opened} />;
}

function Form({ companyId, dealId, subject }: { companyId: string; dealId: string; subject: Subject }) {
  const finish = useFinish();
  const change = useChangeDeal(companyId, dealId);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const guard = useDiscardGuard(reason.trim() !== "", { title: "Discard this reason?", message: "The document stays as it is." });
  const deleting = subject.kind === "DELETE";

  function save() {
    if (change.isPending) return;
    const request = subject.kind === "DELETE" ? deletePaperBody(reason) : paperNotNeededBody(subject.paper.item, reason);
    if (!request.ok) { setError(request.message); return; }
    setError(null);
    change.mutate({ path: subject.kind === "DELETE" ? `documents/${subject.file.id}/delete` : "checklist", body: request.body }, {
      onSuccess: () => { guard.leave(); finish(deleting ? "Document deleted for good" : "Marked as not needed", () => router.back()); },
      onError: failure => setError(failure instanceof ApiError ? failure.message : "This could not be saved. Try again."),
    });
  }

  return (
    <RichSheet
      title={deleting ? "Delete for Good" : "Not Needed"}
      subtitle={subject.kind === "DELETE" ? `${subject.file.title} · ${subject.file.name}` : subject.paper.name}
      onClose={() => router.back()}
      message={error}
      action={{ danger: deleting, title: deleting ? "Delete for Good" : "Mark as Not Needed", busyLabel: deleting ? "Deleting" : "Saving", busy: change.isPending, disabled: !reason.trim(), onPress: save }}
    >
      <Stack.Screen options={{ gestureEnabled: !guard.guarding }} />
      <FormCard
        symbol={deleting ? "trash" : "doc"}
        title="Reason"
        footer={deleting
          ? "This cannot be undone. UAE brokers must keep client and transaction records for at least five years, so delete only a wrong file or one past that time."
          : "It stops counting as missing on this deal. You can change this later."}
      >
        <FieldBox label={deleting ? "Why is it deleted?" : "Why is it not needed?"} value={reason} onChangeText={setReason} multiline autoFocus maxLength={deleting ? 500 : 300} editable={!change.isPending} />
      </FormCard>
    </RichSheet>
  );
}
