import "server-only";

import { canonicalUuid } from "@/modules/organizations/server/identifiers";
import { canReinviteRecipient } from "@/modules/organizations/server/invitation-policy";
import { getTeamPage } from "@/modules/organizations/server/team-service";

import { toMobileTeam } from "../team";

/**
 * GET /api/mobile/team?view=members|invitations&search=&status=&page=: the web's own team lists. Its
 * service checks the filters and that the member is an owner or administrator.
 */
export async function mobileTeam(input: unknown) {
  const { view, ...filters } = (typeof input === "object" && input !== null ? input : {}) as Record<string, unknown>;
  const { data, ...page } = await getTeamPage(filters, view === "invitations");
  return toMobileTeam({
    ...page,
    total: data.total[0]?.count ?? 0,
    members: "memberships" in data ? data.memberships.map(row => ({ ...row, id: canonicalUuid(row.id) })) : [],
    invitations: "invitations" in data
      ? data.invitations.map(row => ({ ...row, membershipId: canonicalUuid(row.membershipId), reinvitable: canReinviteRecipient(row) }))
      : [],
  });
}
