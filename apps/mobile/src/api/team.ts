import { invitationSentSchema, mobileTeamSchema, type GrantedRole, type MobileTeam, type TeamView } from "@estateos/shared/mobile";
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";

import { useIdentity, useSession } from "@/auth/session";
import { SAVES } from "@/lib/haptics";

import { inCompany, queryString } from "./leads";

/*
 * The team: one read of the mobile API, and the web's own endpoints for every change, which check
 * the member's role again. Keys start with the company ID, so switching company drops them.
 */

export interface TeamFilters { view: TeamView; search: string; status: string | null }

export const teamKeys = {
  all: (companyId: string) => [companyId, "team"] as const,
  list: (companyId: string, { view, search, status }: TeamFilters) => [companyId, "team", view, search, status] as const,
};

export const teamPath = ({ view, search, status }: TeamFilters, page: number) => `/api/mobile/team?${queryString({ view, search, status: status ?? undefined, page })}`;

export function useTeam(companyId: string, filters: TeamFilters, enabled: boolean) {
  const { api } = useSession();
  const { uid } = useIdentity();
  const queryClient = useQueryClient();
  return useInfiniteQuery({
    queryKey: teamKeys.list(companyId, filters),
    enabled,
    initialPageParam: 1,
    queryFn: async ({ pageParam, signal }) => inCompany(await api.request(teamPath(filters, pageParam), { schema: mobileTeamSchema, signal }), companyId, queryClient, uid),
    getNextPageParam: (last: MobileTeam) => (last.hasNext ? last.page + 1 : undefined),
    // A search or filter keeps the rows until the new ones arrive; members never stand in for invitations.
    placeholderData: (previous, query) => (query?.queryKey[2] === filters.view ? previous : undefined),
  });
}

export type TeamChange =
  | { kind: "role"; membershipId: string; role: GrantedRole }
  | { kind: "suspend"; membershipId: string }
  | { kind: "revoke"; membershipId: string };

/** The web's endpoint for each change. */
export function teamChangeRequest(change: TeamChange) {
  const { membershipId } = change;
  if (change.kind === "role") return { path: "/api/team/members/role", method: "PATCH" as const, body: { membershipId, role: change.role } };
  if (change.kind === "suspend") return { path: "/api/team/members/suspend", method: "POST" as const, body: { membershipId, status: "SUSPENDED" } };
  return { path: "/api/team/invitations/revoke", method: "POST" as const, body: { membershipId } };
}

export function useTeamChange(companyId: string) {
  const { api } = useSession();
  const queryClient = useQueryClient();
  return useMutation({
    meta: SAVES,
    mutationFn: (change: TeamChange) => {
      const { path, ...request } = teamChangeRequest(change);
      return api.request(path, { ...request, schema: z.unknown(), organizationId: companyId });
    },
    // The row stays busy until the list is fresh. The rest of the company follows: who can be given a lead, what reports count.
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey: teamKeys.all(companyId) });
      void queryClient.invalidateQueries({ queryKey: [companyId], predicate: query => query.queryKey[1] !== "team" });
    },
  });
}

/** Someone new, or a fresh link for an invitation that waits ("reissue") or was revoked ("reinvite"). */
export type InvitationRequest = { email: string; role: GrantedRole } | { renew: "reissue" | "reinvite"; membershipId: string };

export function useInvite(companyId: string) {
  const { api } = useSession();
  const queryClient = useQueryClient();
  return useMutation({
    meta: SAVES,
    mutationFn: (request: InvitationRequest) => {
      const [path, body] = "renew" in request
        ? [`/api/team/invitations/${request.renew}`, { membershipId: request.membershipId }]
        : ["/api/team/invitations", request];
      return api.request(path, { method: "POST", body, schema: invitationSentSchema, organizationId: companyId });
    },
    onSettled: () => { void queryClient.invalidateQueries({ queryKey: teamKeys.all(companyId) }); },
  });
}
