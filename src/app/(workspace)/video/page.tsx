import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { requireCompanyWorkspace } from "@/modules/organizations/server/workspace";
import { VideoHome } from "@/modules/video-calls/components/video-home";

export const metadata: Metadata = { title: "Video calls", robots: { index: false, follow: false } };

async function AuthenticatedVideo() {
  const { activeCompany } = await requireCompanyWorkspace();
  return <VideoHome organizationId={activeCompany.id} canConfigure={activeCompany.role === "OWNER" || activeCompany.role === "ADMIN"} />;
}

export default function VideoPage() {
  return <Suspense fallback={<PageSkeleton />}><AuthenticatedVideo /></Suspense>;
}
