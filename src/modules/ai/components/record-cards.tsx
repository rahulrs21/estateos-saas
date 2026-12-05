import Link from "next/link";
import { Building2, FolderKanban, Home, UserRound } from "lucide-react";
import { cn } from "@/lib/utils";
import type { RecordCard, RecordCardKind } from "../tools/cards";

/*
 * Records found while answering (listings, properties, projects, leads), shown
 * under the answer in the chat and under the caption in voice mode. Each card
 * opens the record's own page, where the usual permissions apply again.
 */

const ICONS: Record<RecordCardKind, typeof Home> = {listing: Home, property: Building2, project: FolderKanban, lead: UserRound};
const KIND_LABELS: Record<RecordCardKind, string> = {listing: "Listing", property: "Property", project: "Project", lead: "Lead"};

export function RecordCards({cards, tone = "default", className}: {cards: RecordCard[]; tone?: "default" | "dark"; className?: string}) {
  if (!cards.length) return null;
  const dark = tone === "dark";
  return <ul aria-label="Records in this answer" data-testid="copilot-record-cards"
    className={cn(dark ? "flex w-full snap-x gap-2 overflow-x-auto pb-1" : "mt-3 grid gap-2 sm:grid-cols-2", className)}>
    {cards.map(card => {
      const Icon = ICONS[card.kind];
      return <li key={card.link} className={cn(dark && "w-60 shrink-0 snap-start")}>
        <Link href={card.link} className={cn("flex h-full items-start gap-2.5 rounded-lg border p-2.5 text-left outline-none transition-colors focus-visible:ring-2",
          dark ? "border-white/10 bg-white/5 text-slate-100 hover:bg-white/10 focus-visible:ring-teal-400" : "bg-background hover:bg-muted/60 focus-visible:ring-ring")}>
          <span className={cn("mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md", dark ? "bg-white/10 text-teal-200" : "bg-muted text-muted-foreground")}>
            <Icon className="size-3.5" aria-hidden="true" /><span className="sr-only">{KIND_LABELS[card.kind]}:</span>
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium" title={card.title}>{card.title}</span>
            {card.subtitle && <span className={cn("block truncate text-xs", dark ? "text-slate-400" : "text-muted-foreground")} title={card.subtitle}>{card.subtitle}</span>}
            {card.price && <span className={cn("mt-0.5 block truncate text-xs font-medium tabular-nums", dark ? "text-teal-200" : "text-foreground")}>{card.price}</span>}
          </span>
        </Link>
      </li>;
    })}
  </ul>;
}
