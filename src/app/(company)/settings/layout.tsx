import { Suspense } from "react";
import WorkspaceLayout from "@/app/(workspace)/workspace/layout";
import { SettingsNavigation } from "@/modules/organizations/components/settings-navigation";
import { requireCompanyWorkspace } from "@/modules/organizations/server/workspace";
export { metadata } from "@/app/(workspace)/workspace/layout";

/** The menu leaves out pages the person's role cannot open. Each page checks the role itself. */
async function Navigation() {
  const { activeCompany } = await requireCompanyWorkspace();
  return <SettingsNavigation role={activeCompany.role} />;
}

export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  return <WorkspaceLayout>
    <div className="lg:grid lg:grid-cols-[13.5rem_minmax(0,1fr)] lg:gap-8">
      <Suspense fallback={<div className="mb-4 h-11 lg:mb-0 lg:h-auto" aria-hidden="true" />}><Navigation /></Suspense>
      <div className="min-w-0 max-w-6xl">{children}</div>
    </div>
  </WorkspaceLayout>;
}
