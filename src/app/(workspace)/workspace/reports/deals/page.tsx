import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { requireSession } from "@/lib/auth/session";
import { DealAccessState } from "@/modules/deals/components/deal-access-state";
import { DealReport } from "@/modules/deals/components/deal-report";
import { getDealReport, type DealReportData } from "@/modules/deals/server/insights";
import { WorkspaceError } from "@/modules/organizations/server/errors";

export const metadata: Metadata = { title: "Deals report" };
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/** Phase 9 D4.1: deals won and lost in a period (docs/DEALS_PLAN.md). */
async function Content({ searchParams }: { searchParams: SearchParams }) {
  await requireSession();
  let data: DealReportData;
  try { data = await getDealReport(await searchParams); }
  catch (error) { if (error instanceof WorkspaceError) return <DealAccessState error={error} what="The Deals report" />; throw error; }
  return <DealReport data={data} />;
}
export default function Page({ searchParams }: { searchParams: SearchParams }) {
  return <Suspense fallback={<PageSkeleton />}><Content searchParams={searchParams} /></Suspense>;
}
