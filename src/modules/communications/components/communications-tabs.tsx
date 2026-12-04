import Link from "next/link";
import { BarChart3, Bot, CalendarDays, LayoutDashboard, Phone, SlidersHorizontal } from "lucide-react";
import { cn } from "@/lib/utils";

const TABS = [
  {key: "overview", label: "Overview", href: "/communications", icon: LayoutDashboard},
  {key: "calls", label: "Calls", href: "/communications/calls", icon: Phone},
  {key: "meetings", label: "Meetings", href: "/communications/meetings", icon: CalendarDays},
  {key: "reports", label: "Reports", href: "/communications/reports", icon: BarChart3},
  {key: "voice", label: "Voice assistant", href: "/communications/voice-assistant", icon: Bot},
  {key: "settings", label: "Settings", href: "/communications/settings", icon: SlidersHorizontal},
] as const;

/**
 * Section navigation for the communication hub: one row that scrolls sideways
 * on phones instead of wrapping. Settings are read-only for managers and
 * agents; the voice assistant is for owners and administrators.
 */
export function CommunicationsTabs({current, role}: {current: (typeof TABS)[number]["key"]; role: "OWNER" | "ADMIN" | "MANAGER" | "AGENT"}) {
  return <nav aria-label="Communications sections" className="-mx-3 overflow-x-auto px-3 no-scrollbar sm:mx-0 sm:px-0">
    <ul className="flex min-w-max gap-1 border-b">
      {TABS.filter(tab => tab.key !== "voice" || role === "OWNER" || role === "ADMIN").map(tab => {
        const active = tab.key === current;
        return <li key={tab.key}><Link href={tab.href} aria-current={active ? "page" : undefined}
          className={cn("group relative -mb-px flex items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-medium whitespace-nowrap transition-colors outline-none focus-visible:rounded-t-md focus-visible:ring-2 focus-visible:ring-ring",
            active ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:border-border hover:text-foreground")}>
          <tab.icon className={cn("size-4", active ? "text-primary" : "text-muted-foreground/80 group-hover:text-foreground")} aria-hidden="true" />
          {tab.key === "settings" && role !== "OWNER" && role !== "ADMIN" ? "Calling rules" : tab.label}
        </Link></li>;
      })}
    </ul>
  </nav>;
}
