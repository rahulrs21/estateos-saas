import Link from "next/link";
import { cn } from "@/lib/utils";

/** The two reports, keeping the chosen days when moving from one to the other. */
export function ReportTabs({ current, from, to }: { current: "leads" | "deals"; from: string; to: string }) {
  const days = `?from=${from}&to=${to}`;
  return <nav aria-label="Reports" className="flex w-fit rounded-lg border bg-muted/50 p-0.5">{([["leads", "Leads", "/workspace/reports"], ["deals", "Deals", "/workspace/reports/deals"]] as const).map(([key, label, path]) =>
    <Link key={key} href={path + days} aria-current={current === key ? "page" : undefined} className={cn("rounded-md px-4 py-1.5 text-sm transition-colors", current === key ? "bg-background font-medium shadow-xs" : "text-muted-foreground hover:text-foreground")}>{label}</Link>)}</nav>;
}
