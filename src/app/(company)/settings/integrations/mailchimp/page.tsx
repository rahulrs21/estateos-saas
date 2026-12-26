import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/shared/page-header";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { MailchimpSettings } from "@/modules/integrations/components/mailchimp-settings";
import { requireActiveOrganizationRequest } from "@/modules/organizations/server/context";
import { canonicalUuid } from "@/modules/organizations/server/identifiers";
import { assertOrganizationAdministrator } from "@/modules/organizations/server/permission-policy";

export const metadata: Metadata = { title: "Mailchimp" };

async function MailchimpContent() {
  const context = await requireActiveOrganizationRequest();
  assertOrganizationAdministrator(context.membership);
  return <div className="space-y-6">
    <PageHeader eyebrow="Integrations" title="Mailchimp" description="Sends contacts who agreed to marketing emails to one Mailchimp audience." />
    <MailchimpSettings organizationId={canonicalUuid(context.organizationId)} />
  </div>;
}

export default function MailchimpPage() {
  return <Suspense fallback={<PageSkeleton />}><MailchimpContent /></Suspense>;
}
