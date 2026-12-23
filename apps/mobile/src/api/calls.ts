import { loggedCallSchema, mobileCallHistorySchema, type callLogRequest, type CallSubject } from "@estateos/shared/mobile";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { useSession } from "@/auth/session";
import { SAVES } from "@/lib/haptics";

import { leadKeys } from "./leads";

/*
 * Calls with a lead or contact, through the web's Communication Hub endpoints: the server decides
 * who may see or log them and checks the company's calling rules.
 */

export const callKeys = {
  history: (companyId: string, subject: CallSubject) => [companyId, "calls", subject.kind, subject.id] as const,
};

/** The latest calls, and whether each number on record may be called. */
export function useCallHistory(companyId: string, subject: CallSubject, enabled = true) {
  const { api } = useSession();
  return useQuery({
    queryKey: callKeys.history(companyId, subject),
    queryFn: ({ signal }) => api.request(`/api/communications/${subject.kind === "LEAD" ? "leads" : "contacts"}/${encodeURIComponent(subject.id)}/calls`, { schema: mobileCallHistorySchema, signal }),
    enabled: enabled && Boolean(subject.id),
  });
}

/** Saves a call that already took place. The request carries its own ID, so sending it twice logs it once. */
export function useLogCall(companyId: string, subject: CallSubject) {
  const { api } = useSession();
  const queryClient = useQueryClient();
  return useMutation({
    meta: SAVES,
    mutationFn: (request: ReturnType<typeof callLogRequest>) =>
      api.request("/api/communications/calls", { method: "POST", body: request, schema: loggedCallSchema, organizationId: companyId }),
    onSuccess: () => {
      // The call also shows in the lead's activity, and a follow-up in its tasks; no need to wait for them.
      void queryClient.invalidateQueries({ queryKey: callKeys.history(companyId, subject) });
      void queryClient.invalidateQueries({ queryKey: leadKeys.all(companyId) });
    },
  });
}
