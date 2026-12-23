import { inboxCountsSchema, meSchema, type MobileVersionPolicy } from "@estateos/shared/mobile";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";

import { useIdentity, useSession } from "@/auth/session";
import { SAVES } from "@/lib/haptics";

import { includeSimulated } from "./inbox";
import { useTasks } from "./tasks";

/*
 * Query keys: ["me", uid] for the person, and [companyId, ...] for everything inside a company,
 * so switching company drops every cached record of the previous one in one call.
 */

const versionPolicySchema: z.ZodType<MobileVersionPolicy> = z.object({ minSupportedVersion: z.string(), latestVersion: z.string() });

/** The server's mobile version policy (public; asked before sign-in). */
export function useVersionPolicy() {
  const { api } = useSession();
  return useQuery({
    queryKey: ["mobile-config"],
    queryFn: ({ signal }) => api.request("/api/mobile/config", { schema: versionPolicySchema, publicEndpoint: true, signal }),
    staleTime: 60 * 60_000,
    retry: 1,
  });
}

export function useMe() {
  const { api } = useSession();
  const { uid } = useIdentity();
  return useQuery({
    queryKey: ["me", uid],
    queryFn: ({ signal }) => api.request("/api/me", { schema: meSchema, signal }),
  });
}

export function useInboxCounts(companyId: string) {
  const { api } = useSession();
  return useQuery({
    queryKey: [companyId, "inbox-counts"],
    // Development builds count the developer-simulator conversations they list (see api/inbox.ts).
    queryFn: ({ signal }) => api.request(`/api/inbox/counts${includeSimulated() ? "?includeSimulated=1" : ""}`, { schema: inboxCountsSchema, organizationId: companyId, signal }),
  });
}

/** Open tasks (follow-ups and work tasks), from the same list the Tasks tab shows. */
export function useTaskCount(companyId: string) {
  return useTasks(companyId, tasks => tasks.tasks.length);
}

/** Makes another company active. The server checks the membership again before switching. */
export function useSwitchCompany() {
  const { api } = useSession();
  const { uid } = useIdentity();
  const queryClient = useQueryClient();
  return useMutation({
    meta: SAVES,
    mutationFn: (organizationId: string) => api.request("/api/organizations/switch", { method: "POST", body: { organizationId }, schema: z.unknown() }),
    onSuccess: async () => {
      // Forget the previous company's data, then reload who the person is in the new one.
      queryClient.removeQueries({ predicate: query => query.queryKey[0] !== "me" && query.queryKey[0] !== "mobile-config" });
      await queryClient.invalidateQueries({ queryKey: ["me", uid] });
    },
  });
}
