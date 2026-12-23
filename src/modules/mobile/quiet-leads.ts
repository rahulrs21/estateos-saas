import { z } from "zod";

import { leadStatuses, type LeadStatus } from "../leads/types";

/**
 * Leads that have gone quiet (GET /api/mobile/leads/quiet), for Today when nothing is due: open
 * leads with no next follow-up and nothing recorded for two weeks, the web's AI Sales rule for a
 * stale lead. Only dates and counts of stored records; no AI call.
 */

export const QUIET_DAYS = 14;
/** How many Today shows, and how many the server checks closely to find them. */
export const QUIET_SHOWN = 3;
export const QUIET_CHECKED = 9;
const DAY = 86_400_000;

export const quietLeadsSchema = z.object({
  companyId: z.string().min(1),
  leads: z.array(z.object({
    id: z.string().min(1),
    name: z.string(),
    status: z.enum(leadStatuses),
    stage: z.string(),
    assignee: z.string().nullable(),
    /** Whole days since the last recorded activity. */
    quietDays: z.number().int().nonnegative(),
  })),
});
export type QuietLeads = z.infer<typeof quietLeadsSchema>;
export type QuietLead = QuietLeads["leads"][number];

export interface QuietCandidate {
  id: string; name: string; status: LeadStatus; stage: string; priority: string; assignee: string | null;
  createdAt: string; updatedAt: string; followUpAt: string | null;
}

const CLOSED = new Set<string>(["WON", "LOST", "CONVERTED"]);
const PRIORITY_ORDER: Record<string, number> = { URGENT: 0, HIGH: 1, NORMAL: 2, LOW: 3 };
const latest = (...times: (string | null | undefined)[]) => Math.max(...times.map(time => (time ? Date.parse(time) : 0)));

/**
 * Leads worth checking, most pressing first: by priority, then the ones that went quiet most
 * recently (the easiest to win back). `recent` holds leads with activity inside the window.
 */
export function quietCandidates<T extends QuietCandidate>(leads: readonly T[], recent: ReadonlySet<string>, now: number): T[] {
  return leads
    .filter(lead => !CLOSED.has(lead.status) && !recent.has(lead.id)
      && now - latest(lead.createdAt, lead.updatedAt) >= QUIET_DAYS * DAY
      && !(lead.followUpAt && Date.parse(lead.followUpAt) >= now))
    .sort((a, b) => (PRIORITY_ORDER[a.priority] ?? 2) - (PRIORITY_ORDER[b.priority] ?? 2)
      || latest(b.createdAt, b.updatedAt) - latest(a.createdAt, a.updatedAt));
}

/** The checked leads with their real last activity; ones contacted inside the window drop out. */
export function toQuietLeads(companyId: string, checked: readonly { lead: QuietCandidate; lastActivityAt: string | null }[], now: number): QuietLeads {
  return {
    companyId,
    leads: checked
      .map(({ lead, lastActivityAt }) => ({ lead, quietDays: Math.floor((now - latest(lead.createdAt, lead.updatedAt, lastActivityAt)) / DAY) }))
      .filter(item => item.quietDays >= QUIET_DAYS)
      .slice(0, QUIET_SHOWN)
      .map(({ lead, quietDays }) => ({ id: lead.id, name: lead.name, status: lead.status, stage: lead.stage, assignee: lead.assignee, quietDays })),
  };
}
