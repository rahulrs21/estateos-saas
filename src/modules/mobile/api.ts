import { z } from "zod";

/**
 * Response shapes the mobile app reads, shared with it through packages/shared. The server builds
 * them; the app parses them with these schemas, so a server change that breaks the app fails
 * loudly at the boundary instead of rendering wrong data.
 */

export const COMPANY_ROLES = ["OWNER", "ADMIN", "MANAGER", "AGENT"] as const;
export type CompanyRole = (typeof COMPANY_ROLES)[number];

export const companyRoleLabels: Record<CompanyRole, string> = {
  OWNER: "Owner",
  ADMIN: "Admin",
  MANAGER: "Manager",
  AGENT: "Agent",
};

const companySchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  role: z.enum(COMPANY_ROLES),
});
export type MobileCompany = z.infer<typeof companySchema>;

/** GET /api/me: who is signed in and which companies they can work in. */
export const meSchema = z.object({
  user: z.object({
    uid: z.string().min(1),
    email: z.string(),
    displayName: z.string().nullable(),
  }),
  companies: z.array(companySchema),
  /** Null until the person picks a company (or when they have none). */
  activeCompany: companySchema.nullable(),
  /** Invitations wait to be accepted on the web. */
  hasPendingInvitations: z.boolean(),
});
export type MeView = z.infer<typeof meSchema>;

/** Builds GET /api/me from the server's workspace, keeping only what the app may see. */
export function toMeView(workspace: {
  user: MeView["user"];
  companies: readonly MobileCompany[];
  activeCompany: MobileCompany | null;
  hasPendingInvitations: boolean;
}): MeView {
  const company = ({ id, name, role }: MobileCompany): MobileCompany => ({ id, name, role });
  return {
    user: { uid: workspace.user.uid, email: workspace.user.email, displayName: workspace.user.displayName },
    companies: workspace.companies.map(company),
    activeCompany: workspace.activeCompany ? company(workspace.activeCompany) : null,
    hasPendingInvitations: workspace.hasPendingInvitations,
  };
}

/** GET /api/inbox/counts (the fields the app shows). */
export const inboxCountsSchema = z.object({
  UNREAD: z.number().int().nonnegative(),
  MINE: z.number().int().nonnegative(),
  UNASSIGNED: z.number().int().nonnegative(),
});
export type InboxCounts = z.infer<typeof inboxCountsSchema>;

/** GET /api/tasks (only what the summary needs; M5 adds the task rows). */
export const myTasksSummarySchema = z.object({
  followUps: z.array(z.unknown()),
  workTasks: z.array(z.unknown()),
});

/** The error body every EstateOS API returns. */
export const apiErrorSchema = z.object({
  error: z.object({ code: z.string(), message: z.string() }),
});
