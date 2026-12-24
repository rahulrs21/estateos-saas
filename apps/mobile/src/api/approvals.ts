import { APPROVAL_PAGE_SIZE, mobileApprovalListSchema, type approvalDecision, type ApprovalView, type MobileApprovalList } from "@estateos/shared/mobile";
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";

import { useSession } from "@/auth/session";
import { SAVES } from "@/lib/haptics";

import { leadKeys } from "./leads";

/*
 * Workflow approvals, through the web's endpoints: the server decides what is listed and who may
 * decide. Keys start with the company ID, so switching company drops them.
 */

export const approvalKeys = {
  all: (companyId: string) => [companyId, "approvals"] as const,
  list: (companyId: string, view: ApprovalView) => [companyId, "approvals", view] as const,
};

/** Waiting requests, or those already decided, newest first. */
export function useApprovals(companyId: string, view: ApprovalView, enabled = true) {
  const { api } = useSession();
  return useInfiniteQuery({
    queryKey: approvalKeys.list(companyId, view),
    enabled,
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) => api.request(`/api/approvals?view=${view}&offset=${pageParam}`, { schema: mobileApprovalListSchema, signal }),
    getNextPageParam: (last: MobileApprovalList, pages) => (last.approvals.length === APPROVAL_PAGE_SIZE ? pages.length * APPROVAL_PAGE_SIZE : undefined),
  });
}

/** How many waiting requests this member can decide ("50+" when there are more pages); undefined until known. */
export function usePendingApprovalCount(companyId: string, enabled: boolean): string | number | undefined {
  const { data } = useApprovals(companyId, "pending", enabled);
  if (!data) return undefined;
  const count = data.pages.flatMap(page => page.approvals).filter(row => row.canDecide).length;
  return data.pages.at(-1)?.approvals.length === APPROVAL_PAGE_SIZE && count ? `${count}+` : count;
}

export function useDecideApproval(companyId: string) {
  const { api } = useSession();
  const queryClient = useQueryClient();
  return useMutation({
    meta: SAVES,
    mutationFn: ({ approvalId, ...body }: { approvalId: string } & ReturnType<typeof approvalDecision>) =>
      api.request(`/api/approvals/${encodeURIComponent(approvalId)}/decide`, { method: "POST", body, schema: z.unknown(), organizationId: companyId }),
    // Also after a refusal: someone else may have decided, or the record changed and the request was closed.
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: approvalKeys.all(companyId) });
      void queryClient.invalidateQueries({ queryKey: leadKeys.all(companyId) });
    },
  });
}
