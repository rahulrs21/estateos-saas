import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { requireSession } from "@/lib/auth/session";
import { LeadSalesPanel } from "@/modules/ai/sales/components/lead-sales-panel";
import { LeadAiCallCard } from "@/modules/ai-calls/components/lead-ai-call-card";
import { CallPanel } from "@/modules/communications/components/call-panel";
import { MeetingPanel } from "@/modules/communications/components/meetings";
import { LeadDealsSection } from "@/modules/deals/components/record-deals-section";
import { LeadDetail } from "@/modules/leads/components/lead-detail";
import { LeadPropertySection } from "@/modules/leads/components/lead-property-section";
import { LeadsAccessState } from "@/modules/leads/components/leads-access-state";
import { getLeadDetailData } from "@/modules/leads/server/views";
import type { LeadDetailData } from "@/modules/leads/types";
import { VideoCallPanel } from "@/modules/video-calls/components/video-panel";
import { WorkspaceError } from "@/modules/organizations/server/errors";

export const metadata: Metadata = { title: "Lead details" };

type DetailProps = { params: Promise<{ leadId: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

async function LeadDetailContent({ params, searchParams }: DetailProps) {
  await requireSession();
  let data: LeadDetailData;
  try {
    const { leadId } = await params;
    const query = await searchParams;
    data = await getLeadDetailData(leadId, query.activityPage, query.followUpPage);
  } catch (error) {
    if (error instanceof WorkspaceError) return <LeadsAccessState error={error} scope="detail" />;
    throw error;
  }
  return <LeadDetail data={data} dealSection={<Suspense fallback={<div role="status" className="animate-pulse rounded-xl border p-6 text-sm text-muted-foreground">Loading deals…</div>}><LeadDealsSection key={data.lead.updatedAt} leadId={data.lead.id} /></Suspense>} callSection={<><LeadAiCallCard leadId={data.lead.id} organizationId={data.organization.id} /><CallPanel subject={{kind: "LEAD", id: data.lead.id}} organizationId={data.organization.id} /><VideoCallPanel subject={{kind: "LEAD", id: data.lead.id, name: data.lead.fullName}} organizationId={data.organization.id} canStart={!data.lead.archivedAt} /><MeetingPanel subject={{kind: "LEAD", id: data.lead.id}} organizationId={data.organization.id} /></>} salesSection={<LeadSalesPanel leadId={data.lead.id} organizationId={data.organization.id} />} propertySection={!data.lead.archivedAt && <Suspense fallback={<div role="status" className="animate-pulse rounded-xl border p-6 text-sm text-muted-foreground">Loading properties and viewings...</div>}><LeadPropertySection key={data.lead.updatedAt} leadId={data.lead.id} /></Suspense>} />;
}

export default function LeadDetailPage(props: DetailProps) {
  return <Suspense fallback={<PageSkeleton />}><LeadDetailContent {...props} /></Suspense>;
}
