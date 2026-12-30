import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { requireSession } from "@/lib/auth/session";
import { DealAccessState } from "@/modules/deals/components/deal-access-state";
import { FinancePage } from "@/modules/deals/components/finance-page";
import { getFinancePageData } from "@/modules/deals/server/commission-views";
import type { FinancePageData } from "@/modules/deals/types";
import { WorkspaceError } from "@/modules/organizations/server/errors";

export const metadata: Metadata = { title: "Finance" };
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

async function Content({ searchParams }: { searchParams: SearchParams }) {
  await requireSession();
  let data: FinancePageData;
  try { data = await getFinancePageData(await searchParams); }
  catch (error) { if (error instanceof WorkspaceError) return <DealAccessState error={error} what="Finance" />; throw error; }
  return <FinancePage data={data} />;
}
export default function Page({ searchParams }: { searchParams: SearchParams }) {
  return <Suspense fallback={<PageSkeleton />}><Content searchParams={searchParams} /></Suspense>;
}
