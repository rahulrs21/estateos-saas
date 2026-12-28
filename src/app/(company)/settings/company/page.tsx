import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { buttonVariants } from "@/components/ui/button";
import { CompanyForm } from "@/modules/organizations/components/company-form";
import { WorkspaceSwitcher } from "@/modules/organizations/components/workspace-switcher";
import { requireCompanyWorkspace } from "@/modules/organizations/server/workspace";
import { getCurrentOrganization } from "@/modules/organizations/server/service";
import { canonicalUuid } from "@/modules/organizations/server/identifiers";

export const metadata: Metadata = { title: "Company settings" };

async function CompanySettings() {
  const workspace = await requireCompanyWorkspace();
  const { organization, membership } = await getCurrentOrganization();
  return <div className="space-y-5">
    <PageHeader title="Company profile" eyebrow="Settings" description="Your agency's details, and the company you are working in." />
    <CompanyForm key={organization.id} canEdit={["OWNER", "ADMIN"].includes(membership.role)} company={{
      id: canonicalUuid(organization.id), name: organization.name, slug: organization.slug,
      emirate: organization.emirate ?? null, contactPhone: organization.contactPhone ?? null,
      companyEmail: organization.companyEmail ?? null, companySize: organization.companySize ?? null,
    }} />
    <section aria-labelledby="your-companies" className="overflow-hidden rounded-xl border bg-card">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-4">
        <div><h2 id="your-companies" className="font-semibold">Your companies</h2><p className="text-sm text-muted-foreground">Each company has its own team and records.</p></div>
        <Link href="/onboarding/company?new=1" className={buttonVariants({ variant: "outline", size: "sm" })}><Plus aria-hidden="true" />New company</Link>
      </header>
      <div className="max-w-md px-5 py-4"><WorkspaceSwitcher companies={workspace.companies} activeId={canonicalUuid(organization.id)} /></div>
    </section>
  </div>;
}
export default function CompanySettingsPage() {
  return <Suspense fallback={<PageSkeleton />}><CompanySettings /></Suspense>;
}
