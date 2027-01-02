import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/shared/page-header";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { CommissionSettings } from "@/modules/deals/components/commission-settings";
import { getCommissionSetup } from "@/modules/deals/server/commission-views";
import { requireActiveOrganizationRequest } from "@/modules/organizations/server/context";
import { assertOrganizationAdministrator } from "@/modules/organizations/server/permission-policy";

export const metadata: Metadata = { title: "Commission" };

async function Content() {
  assertOrganizationAdministrator((await requireActiveOrganizationRequest()).membership);
  return <div className="space-y-5">
    <PageHeader eyebrow="Settings" title="Commission" description="VAT on your fees, and each agent's usual share." />
    <CommissionSettings data={await getCommissionSetup()} />
  </div>;
}
export default function CommissionPage() { return <Suspense fallback={<PageSkeleton />}><Content /></Suspense>; }
