import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { requireCompanyWorkspace } from "@/modules/organizations/server/workspace";
import { VideoCallPage } from "@/modules/video-calls/components/call-page";

export const metadata: Metadata = { title: "Video call", robots: { index: false, follow: false } };

async function AuthenticatedCall({ params }: { params: Promise<{ callId: string }> }) {
  const [{ activeCompany }, { callId }] = await Promise.all([requireCompanyWorkspace(), params]);
  return <VideoCallPage key={callId} callId={callId} organizationId={activeCompany.id} canConfigure={activeCompany.role === "OWNER" || activeCompany.role === "ADMIN"} />;
}

export default function CallPage({ params }: { params: Promise<{ callId: string }> }) {
  return <Suspense fallback={<PageSkeleton />}><AuthenticatedCall params={params} /></Suspense>;
}
