import { z } from "zod";

import { canonicalUuid } from "../organizations/server/identifiers";
import { formatMinorPrice } from "./inventory";

/**
 * Lead detail's AI cards and Best Match (GET /api/mobile/leads/[leadId]/insights). All of it comes
 * from the web's sales intelligence: the rule-based score and follow-up suggestions, the property
 * matching that the lead's property panel uses, and the last analysis and viewing brief Claude
 * wrote for this lead, as stored. Reading makes no AI call and uses no AI allowance. Advisory only.
 */

const id = z.string().min(1);
const text = z.string().nullable();

export const LEAD_NEXT_ACTIONS = [
  "CALL", "WHATSAPP_DRAFT", "EMAIL_DRAFT", "SCHEDULE_FOLLOW_UP", "SCHEDULE_VIEWING", "CONFIRM_VIEWING",
  "RECORD_VIEWING_OUTCOME", "SHARE_PROPERTIES", "UPDATE_REQUIREMENTS", "RECORD_QUALIFICATION",
] as const;
export type LeadNextAction = (typeof LEAD_NEXT_ACTIONS)[number];

const leadAnalysisSchema = z.object({
  summary: z.string(),
  nextActions: z.array(z.object({ title: z.string(), reason: z.string(), type: z.enum(LEAD_NEXT_ACTIONS) })),
  questions: z.array(z.string()),
  followUp: z.string(),
  /** Recommended properties that still match the lead now; the others are left out. */
  properties: z.array(z.object({ propertyId: id, title: z.string(), price: text, why: z.string() })),
  caveats: z.array(z.string()),
  createdAt: z.string(),
  createdBy: z.string(),
  /** The lead was edited or contacted after this was written. */
  outdated: z.boolean(),
});
export type MobileLeadAnalysis = z.infer<typeof leadAnalysisSchema>;

const viewingBriefSchema = z.object({
  summary: z.string(),
  requirements: z.array(z.string()),
  highlights: z.array(z.string()),
  questions: z.array(z.string()),
  watchOuts: z.array(z.string()),
  createdAt: z.string(),
});
export type MobileViewingBrief = z.infer<typeof viewingBriefSchema>;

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
  /** Claude can be asked for a new analysis or brief: it is set up and the lead is not archived. Added 2026-12-23. */
  canAnalyze: z.boolean().optional().default(false),
  /** The last analysis Claude wrote for this lead, or null. Added 2026-12-23. */
  analysis: leadAnalysisSchema.nullable().optional().default(null),
  /** The next scheduled viewing and its brief; null without one or without inventory access. Added 2026-12-23. */
  viewing: z.object({ id, property: z.string(), scheduledAt: z.string(), brief: viewingBriefSchema.nullable() }).nullable().optional().default(null),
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
  canAnalyze: boolean;
  /** When the lead was last edited or contacted. */
  lastChangedAt: string | null;
  analysis: StoredInsight | null;
  viewing: { id: string; property: string; scheduledAt: string; brief: StoredInsight | null } | null;
}

/** A stored AI result; its content is whatever version of the shape was saved then. */
export interface StoredInsight { createdAt: string; createdBy: string; content: unknown }

// What is read from stored content. Rows that do not fit (older versions) count as no result.
const storedAnalysis = z.object({
  analysis: z.object({
    summary: z.string().min(1),
    nextActions: z.array(z.object({ title: z.string(), reason: z.string(), actionType: z.enum(LEAD_NEXT_ACTIONS) })).default([]),
    propertyRecommendations: z.array(z.object({ propertyId: z.string(), whyItFits: z.string() })).default([]),
    questionsToAsk: z.array(z.string()).default([]),
    followUpRecommendation: z.string().default(""),
    caveats: z.array(z.string()).default([]),
  }),
});
const storedBrief = z.object({
  brief: z.object({
    summary: z.string().min(1),
    clientRequirements: z.array(z.string()).default([]),
    propertyHighlights: z.array(z.string()).default([]),
    questionsToClarify: z.array(z.string()).default([]),
    watchOuts: z.array(z.string()).default([]),
  }),
});

type Match = NonNullable<LeadInsightsSource["property"]>["matches"][number];
const matchTitle = (match: Match) => [match.property.project?.projectName, match.property.propertyReference].filter(Boolean).join(" · ");
const matchPrice = (match: Match) => formatMinorPrice(match.listing.askingPriceMinor, match.listing.currency || "AED");

function toAnalysis(source: LeadInsightsSource): MobileLeadAnalysis | null {
  const stored = source.analysis;
  const parsed = stored ? storedAnalysis.safeParse(stored.content) : null;
  if (!stored || !parsed?.success) return null;
  const { analysis } = parsed.data;
  const matches = new Map((source.property?.matches ?? []).map(match => [canonicalUuid(match.property.id), match]));
  return {
    summary: analysis.summary,
    nextActions: analysis.nextActions.map(item => ({ title: item.title, reason: item.reason, type: item.actionType })),
    questions: analysis.questionsToAsk,
    followUp: analysis.followUpRecommendation,
    properties: analysis.propertyRecommendations.flatMap(item => {
      const match = matches.get(canonicalUuid(item.propertyId));
      return match ? [{ propertyId: canonicalUuid(match.property.id), title: matchTitle(match), price: matchPrice(match), why: item.whyItFits }] : [];
    }),
    caveats: analysis.caveats,
    createdAt: stored.createdAt,
    createdBy: stored.createdBy,
    outdated: Boolean(source.lastChangedAt && Date.parse(source.lastChangedAt) > Date.parse(stored.createdAt)),
  };
}

function toBrief(stored: StoredInsight | null): MobileViewingBrief | null {
  const parsed = stored ? storedBrief.safeParse(stored.content) : null;
  if (!stored || !parsed?.success) return null;
  const { brief } = parsed.data;
  return {
    summary: brief.summary, requirements: brief.clientRequirements, highlights: brief.propertyHighlights,
    questions: brief.questionsToClarify, watchOuts: brief.watchOuts, createdAt: stored.createdAt,
  };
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
        price: matchPrice(best),
        title: matchTitle(best),
        reason: [
          budget ? "In budget" : null,
          best.property.community?.trim() || source.lead.preferredLocation?.trim() || null,
          best.property.bedrooms != null ? (best.property.bedrooms === 0 ? "Studio" : `${best.property.bedrooms} beds`) : null,
        ].filter(Boolean).join(" · "),
      } : null,
    } : null,
    canAnalyze: source.canAnalyze,
    analysis: toAnalysis(source),
    viewing: source.viewing ? {
      id: canonicalUuid(source.viewing.id), property: source.viewing.property, scheduledAt: source.viewing.scheduledAt, brief: toBrief(source.viewing.brief),
    } : null,
  };
}
