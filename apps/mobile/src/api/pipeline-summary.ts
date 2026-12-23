import { mobilePipelineSummarySchema, pipelineSummarySchema, type MobilePipelineSummary } from "@estateos/shared/mobile";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { useIdentity, useSession } from "@/auth/session";

import { AI_TIMEOUT_MS } from "./client";
import { inCompany } from "./leads";

const key = (companyId: string) => [companyId, "pipeline-summary"] as const;

/** The member's last pipeline summary, as stored; asking for it uses no AI allowance. */
export function usePipelineSummary(companyId: string) {
  const { api } = useSession();
  const { uid } = useIdentity();
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: key(companyId),
    queryFn: async ({ signal }) => inCompany(await api.request("/api/mobile/pipeline-summary", { schema: mobilePipelineSummarySchema, signal }), companyId, queryClient, uid),
  });
}

/** Asks Claude for a new one, only on a tap. The server picks the leads: the company's for owners and administrators, else the member's own. */
export function useSummarizePipeline(companyId: string) {
  const { api } = useSession();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api.request("/api/ai/sales/dashboard/summaries", { method: "POST", body: {}, schema: pipelineSummarySchema, organizationId: companyId, timeoutMs: AI_TIMEOUT_MS }),
    onSuccess: latest => { queryClient.setQueryData<MobilePipelineSummary>(key(companyId), current => (current ? { ...current, latest } : current)); },
    // It may have been written after the phone lost the connection.
    onError: () => queryClient.invalidateQueries({ queryKey: key(companyId) }),
  });
}
