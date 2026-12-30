import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { requireSession } from "@/lib/auth/session";
import { DealAccessState } from "@/modules/deals/components/deal-access-state";
import { DealsPage } from "@/modules/deals/components/deals-page";
import { getDealsPageData } from "@/modules/deals/server/views";
import type { DealsPageData } from "@/modules/deals/types";
import { WorkspaceError } from "@/modules/organizations/server/errors";

export const metadata: Metadata = { title: "Deals" };
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

async function Content({ searchParams }: { searchParams: SearchParams }) {
  await requireSession();
  let data: DealsPageData;
  try { data = await getDealsPageData(await searchParams); }
  catch (error) { if (error instanceof WorkspaceError) return <DealAccessState error={error} />; throw error; }
  return <DealsPage data={data} />;
}
export default function Page({ searchParams }: { searchParams: SearchParams }) {
  return <Suspense fallback={<PageSkeleton />}><Content searchParams={searchParams} /></Suspense>;
}
