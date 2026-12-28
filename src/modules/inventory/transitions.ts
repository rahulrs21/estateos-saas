/*
 * Status steps for properties and listings: which status may follow which, and who may take the
 * step. Pure, so the server, the web screens and the mobile app read the same rules. The stored
 * mutations enforce the same matrix.
 */

/**
 * Listing workflow. Agents may move their own listings between DRAFT and
 * PENDING_REVIEW; every other step is OWNER/ADMIN only.
 */
export const listingTransitions: Record<string, readonly string[]> = {
  DRAFT: ["PENDING_REVIEW", "ARCHIVED"],
  PENDING_REVIEW: ["DRAFT", "APPROVED", "PAUSED", "ARCHIVED"],
  APPROVED: ["ACTIVE", "PAUSED", "ARCHIVED"],
  ACTIVE: ["PAUSED", "CLOSED", "ARCHIVED"],
  PAUSED: ["ACTIVE", "CLOSED", "ARCHIVED"],
  CLOSED: ["ARCHIVED"],
  ARCHIVED: [],
  // Legacy states remain readable during migration and may only move to the
  // new workflow's closed/archived terminal states.
  UNDER_OFFER: ["CLOSED", "ARCHIVED"], SOLD: ["CLOSED", "ARCHIVED"],
  RENTED: ["CLOSED", "ARCHIVED"], WITHDRAWN: ["ARCHIVED"], EXPIRED: ["ARCHIVED"],
};
export const agentListingStatuses: readonly string[] = ["DRAFT", "PENDING_REVIEW"];

/** Next statuses this viewer may choose for a listing (empty when none). */
export function allowedListingTransitions(current: string, role: string, isAssignedAgent: boolean): string[] {
  const next = listingTransitions[current] ?? [];
  if (role === "OWNER" || role === "ADMIN") return [...next];
  if (role === "AGENT" && isAssignedAgent) return next.filter(status => agentListingStatuses.includes(status));
  return [];
}

/** What a property's inventory status may change to (OWNER/ADMIN only). */
export const inventoryTransitions: Record<string, readonly string[]> = {
  DRAFT: ["AVAILABLE", "INACTIVE"],
  AVAILABLE: ["RESERVED", "SOLD", "RENTED", "INACTIVE"],
  RESERVED: ["AVAILABLE", "SOLD", "RENTED", "INACTIVE"],
  SOLD: ["INACTIVE"], RENTED: ["AVAILABLE", "INACTIVE"], INACTIVE: ["AVAILABLE"],
};
