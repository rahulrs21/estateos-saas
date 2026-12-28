import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/shared/page-header";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { IntegrationsSettings } from "@/modules/integrations/components/integrations-settings";
import { requireActiveOrganizationRequest } from "@/modules/organizations/server/context";
import { canonicalUuid } from "@/modules/organizations/server/identifiers";
import { assertOrganizationAdministrator } from "@/modules/organizations/server/permission-policy";

export const metadata: Metadata = { title: "Integrations" };

async function IntegrationsContent({ searchParams }: { searchParams: Promise<{ tab?: string | string[] }> }) {
  const context = await requireActiveOrganizationRequest();
  assertOrganizationAdministrator(context.membership);
  const { tab } = await searchParams;
  return <div className="space-y-5">
    <PageHeader eyebrow="Settings" title="Integrations" description="The apps connected to EstateOS, and access for new ones." />
    <IntegrationsSettings organizationId={canonicalUuid(context.organizationId)} initialTab={tab === "keys" || tab === "webhooks" ? tab : "apps"} />
  </div>;
}

export default function IntegrationsPage(props: { searchParams: Promise<{ tab?: string | string[] }> }) {
  return <Suspense fallback={<PageSkeleton />}><IntegrationsContent searchParams={props.searchParams} /></Suspense>;
}
