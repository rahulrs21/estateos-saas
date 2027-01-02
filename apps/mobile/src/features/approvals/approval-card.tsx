import { canonicalUuid, formatLeadDate } from "@estateos/shared/leads";
import {
  APPROVAL_STATUS_LABELS, approvalAction, approvalBlocked, approvalChange, approvalReason, approvalResult, approvalTrigger, type MobileApproval,
} from "@estateos/shared/mobile";
import { router } from "expo-router";
import { StyleSheet, View } from "react-native";

import { PrimaryButton, TintedButton } from "@/components/ui/buttons";
import { CardRow } from "@/components/ui/rich-form";
import { Text } from "@/components/ui/text";
import { RichCard } from "@/features/leads/lead-detail-rich";

interface Props {
  approval: MobileApproval;
  now: Date;
  /** The decision being saved: on this card, or on another one (its buttons wait too). */
  saving: "this" | "other" | null;
  onApprove: (approval: MobileApproval) => void;
  onReject: (approval: MobileApproval) => void;
}

/** One request: the exact change the workflow will make, why, and the member's decision or what came of it. */
export function ApprovalCard({ approval, now, saving, onApprove, onReject }: Props) {
  const change = approvalChange(approval);
  const why = approvalReason(approval);
  const blocked = approvalBlocked(approval, now);
  const result = approvalResult(approval);
  const { lead, targetId } = approval;
  const pending = approval.status === "PENDING";

  return (
    <RichCard title={approvalAction(approval)} symbol="shield" accessory={<Text variant="footnote" weight="600" color="secondaryLabel">{APPROVAL_STATUS_LABELS[approval.status]}</Text>}>
      {why ? <Text variant="body">{why}</Text> : null}
      <View>
        {lead ? <CardRow title="Lead" value={lead.fullName} valueLines={2} accessibilityHint="Opens the lead" onPress={() => router.push({ pathname: "/lead/[leadId]", params: { leadId: canonicalUuid(lead.id) } })} /> : null}
        {approval.targetType === "CONVERSATION" && targetId ? <CardRow title="Conversation" value="Open" onPress={() => router.push({ pathname: "/chat/[conversationId]", params: { conversationId: canonicalUuid(targetId) } })} /> : null}
        {change ? <CardRow title="From" value={change.from} valueLines={2} /> : null}
        {change ? <CardRow title="To" value={change.to} valueLines={2} /> : null}
        {pending ? <CardRow title="Decide by" value={formatLeadDate(approval.expiresAt, true)} valueLines={2} /> : null}
        {approval.approver ? <CardRow title="Decided by" value={approval.approver.displayName ?? "Team member"} valueLines={2} /> : null}
        {approval.decidedAt ? <CardRow title={approval.approver ? "Decided on" : "Closed on"} value={formatLeadDate(approval.decidedAt, true)} valueLines={2} /> : null}
      </View>
      {approval.decisionReason ? <Text variant="subhead">{`“${approval.decisionReason}”`}</Text> : null}
      {result ? <Text variant="subhead" color="secondaryLabel">{result}</Text> : null}
      <Text variant="footnote" color="secondaryLabel">
        {`${approval.workflow.name} · after “${approvalTrigger(approval)}” · ${approval.risk.toLowerCase()} risk · asked ${formatLeadDate(approval.requestedAt, true)} for ${approval.requestedBy?.displayName ?? "the workflow's owner"}`}
      </Text>
      {pending && approval.canDecide ? (
        <>
          {approval.selfApproval ? <Text variant="footnote" weight="600">This workflow runs as you. As an owner you may decide it, and the audit log records that you approved your own request.</Text> : null}
          <View style={styles.buttons}>
            <TintedButton title="Reject" size="inline" disabled={saving !== null} onPress={() => onReject(approval)} accessibilityHint="Asks for a reason" />
            <PrimaryButton title="Approve" size="inline" grow busyLabel="Approving" loading={saving === "this"} disabled={saving !== null} onPress={() => onApprove(approval)} />
          </View>
        </>
      ) : blocked ? <Text variant="subhead" color="secondaryLabel">{blocked}</Text> : null}
    </RichCard>
  );
}

const styles = StyleSheet.create({ buttons: { flexDirection: "row", gap: 8, marginTop: 2 } });
