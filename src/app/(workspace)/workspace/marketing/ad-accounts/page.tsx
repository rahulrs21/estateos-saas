import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { requireSession } from "@/lib/auth/session";
import { AdAccounts } from "@/modules/campaigns/components/ad-accounts";
import { CampaignsAccess } from "@/modules/campaigns/components/campaign-pages";
import { listMetaAdAccounts, type MetaAdAccountsView } from "@/modules/campaigns/server/meta-ads";
import { GoogleAdAccounts } from "@/modules/campaigns/components/google-ad-accounts";
import { listGoogleAdsAccounts, type GoogleAdsAccountsView } from "@/modules/campaigns/server/google-ads";
import { requireActiveOrganizationRequest } from "@/modules/organizations/server/context";
import { canonicalUuid } from "@/modules/organizations/server/identifiers";
import { WorkspaceError } from "@/modules/organizations/server/errors";

export const metadata: Metadata = { title: "Ad accounts" };
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/** Phase 7F.2 and 7F.4a: connected Meta ad accounts and Google Ads accounts (owners and administrators; docs/CAMPAIGNS_PLAN.md). */
async function AdAccountsContent({ searchParams }: { searchParams: SearchParams }) {
  await requireSession();
  const params = await searchParams;
  const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? null;
  const kind = first(params.meta);
  let data: MetaAdAccountsView, google: GoogleAdsAccountsView, organizationId: string;
  try {
    const context = await requireActiveOrganizationRequest();
    organizationId = canonicalUuid(context.organizationId);
    [data, google] = await Promise.all([listMetaAdAccounts(context), listGoogleAdsAccounts(context)]);
  } catch (error) {
    if (error instanceof WorkspaceError) return <CampaignsAccess message={error.message} />;
    throw error;
  }
  const reason = first(params.reason);
  const safeReason = reason && /^[A-Z0-9_]{1,60}$/.test(reason) ? reason : null;
  const googleKind = first(params.google);
  // Phase 7F.4a: Google Ads below Meta, with its own notices (?google=choose after sign-in, ?google=failed).
  return <div className="space-y-4 sm:space-y-5" data-testid="ad-accounts">
    <Link href="/workspace/marketing" className="inline-flex items-center gap-2 text-xs font-medium text-muted-foreground hover:text-foreground"><ArrowLeft className="size-3.5" aria-hidden="true" />Back to campaigns</Link>
    <PageHeader eyebrow="Marketing" title="Ad accounts" description="Connect ad accounts so each campaign's spend is read automatically. EstateOS only reads: it never creates or changes ads." />
    {/* Meta and Google Ads side by side on wide screens, stacked on phones. */}
    <div className="grid items-start gap-4 sm:gap-5 xl:grid-cols-2">
    <AdAccounts data={data} organizationId={organizationId} notice={{ kind: kind === "connected" || kind === "failed" ? kind : null, reason: kind ? safeReason : null }} />
    <GoogleAdAccounts data={google} organizationId={organizationId} notice={{ kind: googleKind === "choose" || googleKind === "failed" ? googleKind : null, reason: googleKind ? safeReason : null }} />
    </div>
  </div>;
}

export default function AdAccountsPage({ searchParams }: { searchParams: SearchParams }) {
  return <Suspense fallback={<PageSkeleton />}><AdAccountsContent searchParams={searchParams} /></Suspense>;
}
