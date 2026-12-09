import type { LeadStatus } from "./types";

/** What members see for each pipeline status, on the web and in the mobile app. */
export const leadStatusLabels = {
  NEW: "New",
  CONTACTED: "Contacted",
  QUALIFIED: "Qualified",
  VIEWING_SCHEDULED: "Viewing Scheduled",
  VIEWING_COMPLETED: "Viewing Completed",
  NEGOTIATION: "Negotiation",
  WON: "Won",
  CONVERTED: "Converted",
  LOST: "Lost",
} as const satisfies Record<LeadStatus, string>;

export const leadStatusOptions = ["NEW", "CONTACTED", "QUALIFIED", "VIEWING_SCHEDULED", "VIEWING_COMPLETED", "NEGOTIATION", "WON", "LOST", "CONVERTED"] as const;
