import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";

import { ApiError } from "@/api/client";
import { useVideoCallAction, useVideoCallDetail } from "@/api/video-calls";
import { FormCard } from "@/components/ui/rich-form";
import { RichSheet } from "@/components/ui/rich-sheet";
import { DetailSkeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { useActiveCompany } from "@/features/company/active-company";
import { ColleagueList } from "@/features/video/colleague-list";

/** Invites colleagues to a planned call, or rings them for one that is live. */
export default function VideoCallInviteScreen() {
  const { callId = "" } = useLocalSearchParams<{ callId: string }>();
  const { company } = useActiveCompany();
  const toast = useToast();
  const detail = useVideoCallDetail(company.id, callId);
  const action = useVideoCallAction(company.id, callId);
  const [chosen, setChosen] = useState<string[]>([]);
  const call = detail.data;
  const live = call?.status === "LIVE";
  const problem = action.error ?? (call ? null : detail.error);

  function invite() {
    if (action.isPending || !chosen.length) return;
    action.mutate({ type: "invite", membershipIds: chosen }, { onSuccess: () => { router.back(); toast(live ? "Calling your colleagues" : "Colleagues invited"); } });
  }

  return (
    <RichSheet
      title="Invite Colleagues"
      subtitle={call?.title ?? " "}
      onClose={() => router.back()}
      message={problem ? (problem instanceof ApiError ? problem.message : "Your colleagues could not be invited. Try again.") : null}
      action={call ? { title: live ? "Call Now" : "Invite", busyLabel: "Inviting", busy: action.isPending, disabled: !chosen.length, onPress: invite } : null}
    >
      {call ? (
        <FormCard symbol="people" title="Colleagues" footer={live ? "Their EstateOS rings for a minute." : "They see the call in EstateOS and get a notification."}>
          <ColleagueList companyId={company.id} exclude={[call.me.membershipId, call.host.membershipId, ...call.invitees.map(row => row.membershipId)]} chosen={chosen} onChange={setChosen} disabled={action.isPending} />
        </FormCard>
      ) : detail.isError ? null : <DetailSkeleton label="Loading the video call" />}
    </RichSheet>
  );
}
