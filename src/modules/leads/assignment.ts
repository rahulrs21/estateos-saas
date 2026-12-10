import type { LeadRole } from "./types";

/**
 * Who may reassign a lead, on the web and in the mobile app. The server enforces the same rules
 * (assignLead in leads/server/service.ts); these only decide what to offer.
 */
export function canReassignLead(input: { canManageAssignments: boolean; archived: boolean }) {
  return input.canManageAssignments && !input.archived;
}

/** Reassigning a won, lost or converted lead is an explicit override for owners and administrators. */
export function canOverrideClosedLead(role: LeadRole) {
  return role === "OWNER" || role === "ADMIN";
}

/** The reason recorded when the member gives none (leadAssignmentInputSchema's default). */
export const DEFAULT_ASSIGNMENT_REASON = "Manual assignment";
