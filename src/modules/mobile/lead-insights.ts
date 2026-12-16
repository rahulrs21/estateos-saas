import { z } from "zod";

import { canonicalUuid } from "../organizations/server/identifiers";
import { formatMinorPrice } from "./inventory";

/**
 * Lead detail's AI card and Best Match (GET /api/mobile/leads/[leadId]/insights). Both come from
 * the web's sales intelligence: the rule-based score and follow-up suggestions (no AI call, no AI
 * allowance), and the property matching that the lead's property panel uses. Advisory only.
 */

const id = z.string().min(1);
const text = z.string().nullable();

export const mobileLeadInsightsSchema = z.object({
  companyId: id,
  /** 0–100 from EstateOS rules, or null when there is not enough data (or scoring is not set up). */
  score: z.number().int().min(0).max(100).nullable(),
  /** The most pressing suggestion, or null when nothing needs doing. */
  nextStep: z.object({
    title: z.string(),
    detail: z.string(),
    severity: z.enum(["HIGH", "MEDIUM", "LOW"]),
    /** The suggestion is a message to send (WhatsApp or email): "Draft Message" opens the conversation. */
    message: z.boolean(),
  }).nullable(),
  /** Null when inventory is not available to this member (managers) or the lead is archived. */
  match: z.object({
    /** Available properties checked, and how many matched. */
    reviewed: z.number().int().nonnegative(),
    matched: z.number().int().nonnegative(),
    best: z.object({
      propertyId: id,
      /** "AED 2,810,000". */
      price: text,
      /** "Marisol Yas Gardens · DEMO-P-023". */
      title: z.string(),
      /** "In budget · Yas Island · 3 beds". */
      reason: z.string(),
    }).nullable(),
  }).nullable(),
});
export type MobileLeadInsights = z.infer<typeof mobileLeadInsightsSchema>;

/** What the server reads: the sales module's suggestions and the lead's property matches. */
export interface LeadInsightsSource {
  companyId: string;
  score: number | null;
  suggestions: readonly { severity: "HIGH" | "MEDIUM" | "LOW"; title: string; detail: string; actions: readonly { kind: string }[] }[];
  lead: { preferredLocation: string | null; budgetMin: number | null; budgetMax: number | null };
  property: {
    reviewed: number;
    matches: readonly {
      property: { id: string; propertyReference: string; project?: { projectName: string } | null; bedrooms?: number | null; community?: string | null };
      listing: { askingPriceMinor: string; currency: string };
    }[];
  } | null;
}

const SEVERITY_ORDER = { HIGH: 0, MEDIUM: 1, LOW: 2 } as const;

export function toMobileLeadInsights(source: LeadInsightsSource): MobileLeadInsights {
  const top = [...source.suggestions].sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity])[0];
  const best = source.property?.matches[0];
  const budget = source.lead.budgetMin != null || source.lead.budgetMax != null;
  return {
    companyId: canonicalUuid(source.companyId),
    score: source.score == null ? null : Math.max(0, Math.min(100, Math.round(source.score))),
    nextStep: top ? {
      title: top.title,
      detail: top.detail,
      severity: top.severity,
      message: top.actions.some(action => action.kind === "WHATSAPP_DRAFT" || action.kind === "EMAIL_DRAFT"),
    } : null,
    match: source.property ? {
      reviewed: source.property.reviewed,
      matched: source.property.matches.length,
      best: best ? {
        propertyId: best.property.id,
        price: formatMinorPrice(best.listing.askingPriceMinor, best.listing.currency || "AED"),
        title: [best.property.project?.projectName, best.property.propertyReference].filter(Boolean).join(" · "),
        reason: [
          budget ? "In budget" : null,
          best.property.community?.trim() || source.lead.preferredLocation?.trim() || null,
          best.property.bedrooms != null ? (best.property.bedrooms === 0 ? "Studio" : `${best.property.bedrooms} beds`) : null,
        ].filter(Boolean).join(" · "),
      } : null,
    } : null,
  };
}
