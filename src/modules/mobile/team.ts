import { z } from "zod";

import { companyRoleLabels, type CompanyRole } from "./api";

/**
 * The team on the phone (docs/TEAM.md), for owners and administrators. The list comes from
 * GET /api/mobile/team, built from the web's own; inviting, renewing, revoking, changing a role and
 * suspending use the web's endpoints (/api/team/...), which check every rule again. What is offered
 * here only mirrors those rules, so the app shows no button the server would refuse.
 */

export const TEAM_VIEWS = ["members", "invitations"] as const;
export type TeamView = (typeof TEAM_VIEWS)[number];
/** Rows per page (server/team-service.ts). */
export const TEAM_PAGE_SIZE = 25;
const TEAM_LAST_PAGE = 401;

export const GRANTED_ROLES = ["ADMIN", "MANAGER", "AGENT"] as const;
export type GrantedRole = (typeof GRANTED_ROLES)[number];
export const TEAM_ROLES_EXPLAINED: Record<GrantedRole, string> = {
  ADMIN: "Works with every lead and most settings in the company, and manages managers and agents.",
  MANAGER: "Sees campaigns and approvals, and works on the leads assigned to them.",
  AGENT: "Works on the leads assigned to them.",
};

/** Owners and administrators; the server refuses everyone else. */
export const managesTeam = (role: string) => role === "OWNER" || role === "ADMIN";

/** The roles this member may give: always below their own. */
export function grantableRoles(role: string): GrantedRole[] {
  return role === "OWNER" ? [...GRANTED_ROLES] : role === "ADMIN" ? ["MANAGER", "AGENT"] : [];
}

const role = z.enum(["OWNER", "ADMIN", "MANAGER", "AGENT"]);

export const mobileTeamMemberSchema = z.object({
  id: z.string().min(1),
  name: z.string().nullable(),
  email: z.string(),
  role,
  status: z.string(),
  isYou: z.boolean(),
  /** An active member below this one: their role can change and they can be suspended. */
  canManage: z.boolean(),
});
export type MobileTeamMember = z.infer<typeof mobileTeamMemberSchema>;

export const INVITATION_STATES = ["PENDING", "EXPIRED", "ACCEPTED", "REVOKED"] as const;
export const mobileInvitationSchema = z.object({
  /** The reserved membership: what the web's endpoints take. */
  id: z.string().min(1),
  email: z.string(),
  role,
  state: z.enum(INVITATION_STATES),
  delivery: z.enum(["NOT_SENT", "PREVIEW", "ACCEPTED", "FAILED"]),
  expiresAt: z.string(),
  /** Waiting: a new link can be made, or the invitation revoked. */
  canRenew: z.boolean(),
  /** Revoked and never accepted: the person can be invited again. */
  canReinvite: z.boolean(),
});
export type MobileInvitation = z.infer<typeof mobileInvitationSchema>;

export const mobileTeamSchema = z.object({
  companyId: z.string().min(1),
  page: z.number(),
  total: z.number(),
  hasNext: z.boolean(),
  members: z.array(mobileTeamMemberSchema),
  invitations: z.array(mobileInvitationSchema),
});
export type MobileTeam = z.infer<typeof mobileTeamSchema>;

/** The parts of the web's getTeamPage result the app shows; the server adds `reinvitable`, by the web's own rule. */
export interface TeamSource {
  organization: { id: string };
  actor: { id: string; role: string };
  filters: { page: number };
  total: number;
  now: string;
  members: { id: string; email: string; role: string; status: string; userProfile?: { displayName: string } | null }[];
  invitations: { membershipId: string; email: string; role: string; status: string; deliveryStatus: string; expiresAt: string; reinvitable: boolean }[];
}

export function toMobileTeam(data: TeamSource): MobileTeam {
  const { actor, filters: { page }, total } = data;
  const below = (target: string) => (grantableRoles(actor.role) as string[]).includes(target);
  return {
    companyId: data.organization.id, page, total, hasNext: page < TEAM_LAST_PAGE && page * TEAM_PAGE_SIZE < total,
    members: data.members.map(row => ({
      id: row.id, name: row.userProfile?.displayName || null, email: row.email, role: row.role as CompanyRole, status: row.status,
      isYou: row.id === actor.id, canManage: row.id !== actor.id && row.status === "ACTIVE" && below(row.role),
    })),
    invitations: data.invitations.map(row => ({
      id: row.membershipId, email: row.email, role: row.role as CompanyRole,
      state: (row.status === "PENDING" && Date.parse(row.expiresAt) <= Date.parse(data.now) ? "EXPIRED" : row.status) as MobileInvitation["state"],
      delivery: row.deliveryStatus as MobileInvitation["delivery"], expiresAt: row.expiresAt,
      canRenew: row.status === "PENDING" && below(row.role), canReinvite: row.reinvitable && below(row.role),
    })),
  };
}

/** What the invitation endpoints answer. In development and staging nothing is emailed and the link comes back, once. */
export const invitationSentSchema = z.object({
  delivery: z.object({ mode: z.enum(["preview", "accepted", "failed"]), message: z.string(), previewUrl: z.string().optional() }),
});
export type InvitationSent = z.infer<typeof invitationSentSchema>;

const STATUS_LABELS: Record<string, string> = { ACTIVE: "Active", SUSPENDED: "Suspended", PENDING: "Waiting for approval", REMOVED: "Removed", REVOKED: "Revoked", INVITED: "Invited" };
/** "Agent", or "Agent · Suspended" when not active. */
export const memberLine = (member: Pick<MobileTeamMember, "role" | "status">) =>
  [companyRoleLabels[member.role], member.status === "ACTIVE" ? null : STATUS_LABELS[member.status] ?? member.status].filter(Boolean).join(" · ");
export const TEAM_STATUS_CHOICES = {
  members: ["ACTIVE", "SUSPENDED", "REMOVED"].map(value => ({ value, label: STATUS_LABELS[value]! })),
  invitations: [{ value: "PENDING", label: "Waiting" }, { value: "ACCEPTED", label: "Accepted" }, { value: "REVOKED", label: "Revoked" }],
};
export const INVITATION_STATE_LABELS: Record<MobileInvitation["state"], string> = { PENDING: "Waiting", EXPIRED: "Expired", ACCEPTED: "Accepted", REVOKED: "Revoked" };
export const INVITATION_DELIVERY_LABELS: Record<MobileInvitation["delivery"], string> = {
  NOT_SENT: "Email not sent", PREVIEW: "Link to share, no email sent", ACCEPTED: "Email sent", FAILED: "Email not confirmed",
};

const email = z.string().trim().toLowerCase().pipe(z.email().max(254));
/** The address as the server will keep it, or null when it is not one. */
export const inviteEmail = (value: string) => email.safeParse(value).data ?? null;
