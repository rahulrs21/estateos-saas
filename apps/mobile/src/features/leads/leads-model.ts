import { LEAD_CHANNEL_LABELS, leadInitials, type LeadStatus } from "@estateos/shared/leads";
import type { MobileLeadList, MobileLeadSummary } from "@estateos/shared/mobile";

import type { LeadListFilters } from "@/api/leads";

/*
 * What the Leads list shows (02 Leads in DESIGN_SPEC.md), from GET /api/mobile/leads. Pure, so
 * tests cover it without rendering.
 */

/** The segmented control: All, New, Qualified, Won, each with its count. */
export const LEAD_SEGMENTS = [
  { status: "", label: "All", metric: "total" },
  { status: "NEW", label: "New", metric: "new" },
  { status: "QUALIFIED", label: "Qualified", metric: "qualified" },
  { status: "WON", label: "Won", metric: "won" },
] as const satisfies readonly { status: LeadStatus | ""; label: string; metric: keyof MobileLeadList["metrics"] }[];

/** "All 67", "New 30"…; just the names until the counts arrive. */
export function segmentLabels(metrics: MobileLeadList["metrics"] | undefined) {
  return LEAD_SEGMENTS.map(segment => (metrics ? `${segment.label} ${metrics[segment.metric].toLocaleString("en-GB")}` : segment.label));
}

/** The filter menu's choices (the segments filter by stage). */
export type LeadQuickFilter = "mine" | "overdue" | "today" | null;

export const LEAD_QUICK_FILTERS: { value: Exclude<LeadQuickFilter, null>; label: string }[] = [
  { value: "mine", label: "Assigned to Me" },
  { value: "overdue", label: "Follow-up Overdue" },
  { value: "today", label: "Created Today" },
];

/** A link's ?filter= (from Today, notifications or the filter menu); anything else is no filter. */
export function quickFilterFrom(value: unknown): LeadQuickFilter {
  return value === "mine" || value === "overdue" || value === "today" ? value : null;
}

/** The list request for a segment, a quick filter and a search. "Assigned to me" needs the member's ID from the first page. */
export function leadFilters(input: { status: LeadStatus | ""; quick: LeadQuickFilter; search: string; membershipId: string | null }): LeadListFilters {
  return {
    search: input.search,
    status: input.status,
    assignedTo: input.quick === "mine" ? input.membershipId : null,
    overdue: input.quick === "overdue",
    createdToday: input.quick === "today",
  };
}

/** "AED 2.25M – 3.23M · Yas Island", "Up to AED 5M · Meta lead ad": budget, then where, else how the lead came in. */
export function leadSubtitle(lead: MobileLeadSummary) {
  const where = lead.location ?? (lead.channel ? LEAD_CHANNEL_LABELS[lead.channel] : null);
  const parts = [lead.budget, where].filter((part): part is string => Boolean(part));
  return parts.length ? parts.join(" · ") : (lead.interest ?? lead.phone ?? lead.email ?? "");
}

export const leadRowInitials = (name: string) => leadInitials(name) || null;

const MONTH = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Dubai", month: "long" });
const YEAR = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Dubai", year: "numeric" });

/** "DECEMBER" this year, "NOVEMBER 2025" before it, in Dubai time. */
export function monthTitle(createdAt: string, now: Date) {
  const date = new Date(createdAt);
  if (!Number.isFinite(date.getTime())) return "";
  const month = MONTH.format(date).toUpperCase();
  return YEAR.format(date) === YEAR.format(now) ? month : `${month} ${YEAR.format(date)}`;
}

export type LeadListItem =
  | { type: "header"; key: string; title: string }
  | { type: "row"; key: string; lead: MobileLeadSummary; first: boolean; last: boolean };

/**
 * Rows grouped by the month they came in (the list arrives newest first), each month an inset
 * group: the first and last rows round its corners, and rows between get a hairline.
 */
export function leadListItems(leads: readonly MobileLeadSummary[], now: Date): LeadListItem[] {
  const items: LeadListItem[] = [];
  let current: string | null = null;
  leads.forEach((lead, index) => {
    const title = monthTitle(lead.createdAt, now);
    const next = leads[index + 1];
    const first = title !== current;
    if (first) {
      items.push({ type: "header", key: `month:${title}:${index}`, title });
      current = title;
    }
    items.push({ type: "row", key: lead.id, lead, first, last: !next || monthTitle(next.createdAt, now) !== title });
  });
  return items;
}
