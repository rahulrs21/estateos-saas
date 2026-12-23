import { z } from "zod";

import { leadStatuses } from "../leads/types";

/**
 * Sales AI the app reads outside a lead: the leads that match a property (GET
 * /api/ai/sales/properties/[propertyId]/leads, EstateOS rules, no AI call) and Claude's summary of
 * the pipeline (GET /api/mobile/pipeline-summary for the member's last one, POST
 * /api/ai/sales/dashboard/summaries for a new one). Advisory only.
 */

const id = z.string().min(1);
const count = z.number().int().nonnegative();

/** The web's own answer, keeping what the phone shows. */
export const propertyLeadsSchema = z.object({
  /** Leads that meet the most recorded requirements first; at most 50. */
  matches: z.array(z.object({ leadId: id, name: z.string(), status: z.enum(leadStatuses), reasons: z.array(z.string()) })),
  totalMatches: count,
  /** Why nothing was matched ("This property is not available…"), or null. */
  note: z.string().nullable(),
});
export type PropertyLeads = z.infer<typeof propertyLeadsSchema>;

/** One pipeline summary, as the web's POST answers it. */
export const pipelineSummarySchema = z.object({
  id,
  summary: z.object({
    headline: z.string(),
    observations: z.array(z.string()),
    suggestedFocus: z.array(z.string()),
    dataLimitations: z.array(z.string()),
  }),
  /** Numbers in the text that are not among the recorded figures. */
  unverifiedFigures: z.array(z.string()),
  /** "Whole company" or "Leads assigned to you". */
  scope: z.string(),
  createdAt: z.string(),
});
export type PipelineSummary = z.infer<typeof pipelineSummarySchema>;

export const mobilePipelineSummarySchema = z.object({
  companyId: id,
  /** Claude is set up on the server, so a new summary can be asked for. */
  canSummarize: z.boolean(),
  /** The member's own last summary (summaries are private to whoever asked), or null. */
  latest: pipelineSummarySchema.nullable(),
});
export type MobilePipelineSummary = z.infer<typeof mobilePipelineSummarySchema>;

const storedSummary = pipelineSummarySchema.omit({ id: true, createdAt: true });

/** A stored summary in the shape a new one arrives in; null for content from another version. */
export function toPipelineSummary(row: { id: string; createdAt: string; content: unknown }): PipelineSummary | null {
  const parsed = storedSummary.safeParse(row.content);
  return parsed.success ? { ...parsed.data, id: row.id, createdAt: row.createdAt } : null;
}
