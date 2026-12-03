import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { requireSession } from "@/lib/auth/session";
import { AdAccounts } from "@/modules/campaigns/components/ad-accounts";
import { CampaignsAccess } from "@/modules/campaigns/components/campaign-pages";
import { listMetaAdAccounts, type MetaAdAccountsView } from "@/modules/campaigns/server/meta-ads";
import { GoogleAdAccounts } from "@/modules/campaigns/components/google-ad-accounts";
import { listGoogleAdsAccounts, type GoogleAdsAccountsView } from "@/modules/campaigns/server/google-ads";
import { TikTokAdAccounts } from "@/modules/campaigns/components/tiktok-ad-accounts";
import { listTikTokAdsAccounts, type TikTokAdsAccountsView } from "@/modules/campaigns/server/tiktok-ads";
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
  let data: MetaAdAccountsView, google: GoogleAdsAccountsView, tiktok: TikTokAdsAccountsView, organizationId: string;
  try {
    const context = await requireActiveOrganizationRequest();
    organizationId = canonicalUuid(context.organizationId);
    [data, google, tiktok] = await Promise.all([listMetaAdAccounts(context), listGoogleAdsAccounts(context), listTikTokAdsAccounts(context)]);
  } catch (error) {
    if (error instanceof WorkspaceError) return <CampaignsAccess message={error.message} />;
    throw error;
  }
  const reason = first(params.reason);
  const safeReason = reason && /^[A-Z0-9_]{1,60}$/.test(reason) ? reason : null;
  const googleKind = first(params.google);
  const tiktokKind = first(params.tiktok);
  // Phase 7F.4a: Google Ads below Meta, with its own notices (?google=choose after sign-in, ?google=failed).
  return <div className="space-y-8">
    <AdAccounts data={data} organizationId={organizationId} notice={{ kind: kind === "connected" || kind === "failed" ? kind : null, reason: kind ? safeReason : null }} />
    <GoogleAdAccounts data={google} organizationId={organizationId} notice={{ kind: googleKind === "choose" || googleKind === "failed" ? googleKind : null, reason: googleKind ? safeReason : null }} />
    {/* Phase 7F.4b: TikTok, with its own notices (?tiktok=choose after authorization, ?tiktok=failed). */}
    <TikTokAdAccounts data={tiktok} organizationId={organizationId} notice={{ kind: tiktokKind === "choose" || tiktokKind === "failed" ? tiktokKind : null, reason: tiktokKind ? safeReason : null }} />
  </div>;
}

export default function AdAccountsPage({ searchParams }: { searchParams: SearchParams }) {
  return <Suspense fallback={<PageSkeleton />}><AdAccountsContent searchParams={searchParams} /></Suspense>;
}
