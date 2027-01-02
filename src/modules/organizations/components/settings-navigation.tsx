"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowUpRight, Blocks, Building2, Check, ChevronsUpDown, Globe, Inbox, Megaphone, Percent, Phone, Share2, Store, UsersRound, WandSparkles, type LucideIcon } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { settingsGroupsFor, settingsItemAt, type SettingsItem } from "@/config/settings-navigation";
import { cn } from "@/lib/utils";

const ICONS: Record<SettingsItem["id"], LucideIcon> = {
  company: Building2, team: UsersRound, commission: Percent, "lead-distribution": Share2, "lead-forms": Globe, "meta-lead-ads": Megaphone,
  integrations: Blocks, "property-portals": Store, inbox: Inbox, calling: Phone, "ai-content": WandSparkles,
};

/** The Settings menu: a grouped list beside the page on wide screens, one button that opens it on smaller ones. */
export function SettingsNavigation({ role }: { role: string | null }) {
  const pathname = usePathname();
  const groups = settingsGroupsFor(role);
  const current = settingsItemAt(pathname);
  const CurrentIcon = current ? ICONS[current.id] : Building2;

  return <>
    <div className="mb-4 lg:hidden">
      <DropdownMenu>
        <DropdownMenuTrigger aria-label="Settings menu" data-testid="settings-menu"
          className="flex h-11 w-full items-center gap-2.5 rounded-lg border bg-card px-3 text-left text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring sm:max-w-xs">
          <CurrentIcon className="size-4 shrink-0 text-primary" aria-hidden="true" /><span className="min-w-0 flex-1 truncate">{current?.title ?? "Settings"}</span>
          <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="max-h-[70dvh] w-72 overflow-y-auto">
          {groups.map(group => <DropdownMenuGroup key={group.label}>
            <DropdownMenuLabel>{group.label}</DropdownMenuLabel>
            {group.items.map(item => {
              const Icon = ICONS[item.id];
              return <DropdownMenuItem key={item.id} render={<Link href={item.href} />} className="min-h-10">
                <Icon aria-hidden="true" /><span className="flex-1">{item.title}</span>
                {item === current ? <Check aria-hidden="true" /> : item.elsewhere && <ArrowUpRight aria-hidden="true" />}
              </DropdownMenuItem>;
            })}
          </DropdownMenuGroup>)}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>

    <nav aria-label="Settings" className="hidden self-start lg:sticky lg:top-5 lg:block" data-testid="settings-nav">
      {groups.map(group => <div key={group.label} className="mb-5">
        <h2 className="mb-1.5 px-3 text-[11px] font-medium text-muted-foreground">{group.label}</h2>
        <ul className="space-y-0.5">{group.items.map(item => {
          const Icon = ICONS[item.id], active = item.id === current?.id;
          return <li key={item.id}><Link href={item.href} aria-current={active ? "page" : undefined}
            className={cn("flex h-9 items-center gap-2.5 rounded-lg px-3 text-[13px] font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
              active ? "bg-card text-foreground shadow-xs ring-1 ring-border" : "text-muted-foreground hover:bg-muted/60 hover:text-foreground")}>
            <Icon className={cn("size-4 shrink-0", active && "text-primary")} aria-hidden="true" /><span className="min-w-0 flex-1 truncate">{item.title}</span>
            {item.elsewhere && <ArrowUpRight className="size-3.5 shrink-0 opacity-60" aria-hidden="true" />}
          </Link></li>;
        })}</ul>
      </div>)}
    </nav>
  </>;
}
