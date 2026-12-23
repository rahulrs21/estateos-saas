"use client";

import { useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { SidebarProvider } from "@/components/ui/sidebar";
import { WorkspaceSidebar } from "@/components/layout/workspace-sidebar";
import { WorkspaceHeader, type WorkspaceHeaderProps } from "@/components/layout/workspace-header";
import { MobileTabBar } from "@/components/layout/mobile-tab-bar";
import { WallpaperContext } from "@/components/layout/wallpaper-context";
import { WorkspaceWallpaper } from "@/components/layout/workspace-wallpaper";
import { findWallpaper } from "@/modules/preferences/wallpapers";
import { CallAlertSync } from "@/modules/push/components/call-alerts";
import { IncomingVideoCall } from "@/modules/video-calls/components/ringing";
import type { CompanyWorkspace } from "@/modules/organizations/types";

interface WorkspaceShellProps extends Omit<WorkspaceHeaderProps, "company"> {
  children: ReactNode;
  workspace: CompanyWorkspace;
  /** The person's saved wallpaper (a catalogue id), or null. */
  wallpaper?: string | null;
}

export function WorkspaceShell({ children, user, workspace, wallpaper: saved = null }: WorkspaceShellProps) {
  // The picker applies a choice here at once; the saved value then arrives with the refreshed page.
  const [wallpaper, setWallpaper] = useState(saved);
  const [lastSaved, setLastSaved] = useState(saved);
  if (saved !== lastSaved) { setLastSaved(saved); setWallpaper(saved); }
  const context = useMemo(() => ({ wallpaper, setWallpaper }), [wallpaper]);
  const on = findWallpaper(wallpaper) !== null;
  return (
    <WallpaperContext.Provider value={context}>
    <SidebarProvider key={workspace.activeCompany?.id ?? "workspace"} defaultOpen style={{ "--sidebar-width": "15.5rem", "--sidebar-width-icon": "3.5rem" } as CSSProperties}>
      <WorkspaceSidebar workspace={workspace} />
      {/* Layering without a layer of its own: the wallpaper is fixed at the base (z-0), and the header, main and footer
          are positioned, so they paint above it in order. This column must not become a stacking layer itself (no
          isolate, z-index, transform or filter): the full-screen views pages open inside it (the page editor, design
          previews, lightboxes) have to rank against the sidebar (z-10), or the sidebar shows over them. */}
      <div className="flex min-w-0 flex-1 flex-col" data-wallpaper={on ? "on" : undefined}>
        <WorkspaceWallpaper id={wallpaper} />
        <WorkspaceHeader user={user} company={workspace.activeCompany} />
        {/* Page gutters are set here once for every module; pages add no outer padding of their own. */}
        <main id="main-content" tabIndex={-1} className="relative w-full min-w-0 flex-1 px-3 pt-3 pb-[calc(5rem+env(safe-area-inset-bottom))] outline-none sm:px-4 md:py-5 lg:px-5">
          <div className="mx-auto w-full max-w-[1920px]">{children}</div>
        </main>
        <footer className="relative hidden flex-wrap items-center justify-between gap-2 px-4 pb-4 text-[11px] text-muted-foreground md:flex lg:px-5">
          <p>EstateOS <span aria-hidden="true">·</span> Built around your agency</p><p className="truncate">{workspace.activeCompany?.name}</p>
        </footer>
        <MobileTabBar />
        {workspace.activeCompany && <><IncomingVideoCall organizationId={workspace.activeCompany.id} /><CallAlertSync organizationId={workspace.activeCompany.id} /></>}
      </div>
    </SidebarProvider>
    </WallpaperContext.Provider>
  );
}
