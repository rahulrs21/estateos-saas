import { APPROVAL_REASON_MAX, approvalAction, approvalDecision, canReject, seesApprovals, type MobileApproval } from "@estateos/shared/mobile";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";

import { useApprovals, useDecideApproval } from "@/api/approvals";
import { ApiError } from "@/api/client";
import { FieldBox, FormCard } from "@/components/ui/rich-form";
import { RichSheet } from "@/components/ui/rich-sheet";
import { DetailSkeleton } from "@/components/ui/skeleton";
import { useActiveCompany } from "@/features/company/active-company";
import { useFinish } from "@/lib/action-done";
import { useDiscardGuard } from "@/lib/use-discard-guard";

/** Rejecting needs a reason, which the audit log keeps. The workflow run ends and nothing changes. */
export default function ApprovalRejectScreen() {
  const { approvalId = "" } = useLocalSearchParams<{ approvalId: string }>();
  const { company } = useActiveCompany();
  const list = useApprovals(company.id, "pending", seesApprovals(company.role));
  const [opened, setOpened] = useState<MobileApproval | null>(null);
  const found = list.data?.pages.flatMap(page => page.approvals).find(row => row.id === approvalId);
  if (!opened && found) setOpened(found);
  if (opened) return <Form companyId={company.id} approval={opened} />;
  const waiting = list.isPending && list.fetchStatus !== "idle";
  return (
    <RichSheet title="Reject Request" subtitle=" " onClose={() => router.back()} message={waiting ? null : list.error instanceof ApiError ? list.error.message : "This request is no longer waiting."}>
      {waiting ? <DetailSkeleton label="Loading the request" /> : null}
    </RichSheet>
  );
}

function Form({ companyId, approval }: { companyId: string; approval: MobileApproval }) {
  const finish = useFinish();
  const decide = useDecideApproval(companyId);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const guard = useDiscardGuard(reason.trim() !== "", { title: "Discard this reason?", message: "The request keeps waiting." });

  function save() {
    if (decide.isPending) return;
    if (!canReject(reason)) { setError("Give a short reason for rejecting."); return; }
    setError(null);
    decide.mutate({ approvalId: approval.id, ...approvalDecision("REJECTED", approval.snapshotHash, reason) }, {
      onSuccess: () => { guard.leave(); finish("Request rejected", () => router.back()); },
      onError: failure => setError(failure instanceof ApiError ? failure.message : "The decision could not be saved. Try again."),
    });
  }

  return (
    <RichSheet
      title="Reject Request"
      subtitle={[approval.lead?.fullName, approvalAction(approval)].filter(Boolean).join(" · ")}
      onClose={() => router.back()}
      message={error}
      action={{ danger: true, title: "Reject", busyLabel: "Saving", busy: decide.isPending, onPress: save }}
    >
      <Stack.Screen options={{ gestureEnabled: !guard.guarding }} />
      <FormCard symbol="doc" title="Reason" footer="Nothing changes, and this workflow run ends. The reason is kept with the request.">
        <FieldBox label="Why are you rejecting it?" value={reason} onChangeText={setReason} placeholder="For example, the agent is already in contact" multiline maxLength={APPROVAL_REASON_MAX} editable={!decide.isPending} autoFocus />
      </FormCard>
    </RichSheet>
  );
}
