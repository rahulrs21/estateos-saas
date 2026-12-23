import "server-only";

import type { z } from "zod";

import { getSummary, type PipelineSummaryView, type propertyMatchingLeads } from "@/modules/ai/sales/server/service";
import { listMySummaries } from "@/modules/ai/sales/server/store";
import { aiConfiguration } from "@/modules/ai/server/anthropic";
import { requireActiveOrganizationRequest } from "@/modules/organizations/server/context";
import { canonicalUuid } from "@/modules/organizations/server/identifiers";

import { toPipelineSummary, type MobilePipelineSummary, type pipelineSummarySchema, type propertyLeadsSchema } from "../sales-ai";

// Compile-time guard: the app reads these two answers straight from the web's endpoints.
type Matches = Awaited<ReturnType<typeof propertyMatchingLeads>>;
const summaryFits = (view: PipelineSummaryView): z.input<typeof pipelineSummarySchema> => view;
const matchesFit = (view: Matches): Omit<z.input<typeof propertyLeadsSchema>, "matches"> & { matches: { leadId: string; name: string; status: string; reasons: string[] }[] } => view;
void summaryFits; void matchesFit;

/** GET /api/mobile/pipeline-summary: the member's own last pipeline summary, as stored. No AI call. */
export async function mobilePipelineSummary(): Promise<MobilePipelineSummary> {
  const context = await requireActiveOrganizationRequest();
  const [newest] = await listMySummaries(context);
  return {
    companyId: canonicalUuid(context.organizationId),
    canSummarize: aiConfiguration().ok,
    latest: newest ? toPipelineSummary(await getSummary(context, newest.id)) : null,
  };
}
