import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { requireSession } from "@/lib/auth/session";
import { DealAccessState } from "@/modules/deals/components/deal-access-state";
import { DealDetailPage } from "@/modules/deals/components/deal-detail";
import { getDealPageData } from "@/modules/deals/server/views";
import type { DealPageData } from "@/modules/deals/types";
import { WorkspaceError } from "@/modules/organizations/server/errors";

export const metadata: Metadata = { title: "Deal" };
type Params = Promise<{ dealId: string }>;

async function Content({ params }: { params: Params }) {
  await requireSession();
  let data: DealPageData;
  try { data = await getDealPageData((await params).dealId); }
  catch (error) { if (error instanceof WorkspaceError) return <DealAccessState error={error} detail />; throw error; }
  return <DealDetailPage data={data} />;
}
export default function Page({ params }: { params: Params }) {
  return <Suspense fallback={<PageSkeleton />}><Content params={params} /></Suspense>;
}
