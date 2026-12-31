import Link from "next/link";
import { Building2, FolderKanban, Handshake, Home, UserRound } from "lucide-react";
import { cn } from "@/lib/utils";
import type { RecordCard, RecordCardKind } from "../tools/cards";

/*
 * Records found while answering (listings, properties, projects, leads, deals), shown
 * under the answer in the chat and under the caption in voice mode. Each card
 * opens the record's own page, where the usual permissions apply again.
 */

const ICONS: Record<RecordCardKind, typeof Home> = {listing: Home, property: Building2, project: FolderKanban, lead: UserRound, deal: Handshake};
const KIND_LABELS: Record<RecordCardKind, string> = {listing: "Listing", property: "Property", project: "Project", lead: "Lead", deal: "Deal"};

export function RecordCards({cards, tone = "default", className}: {cards: RecordCard[]; tone?: "default" | "dark"; className?: string}) {
  if (!cards.length) return null;
  const dark = tone === "dark";
  return <ul aria-label="Records in this answer" data-testid="copilot-record-cards"
    // grid-cols-1 (minmax(0, 1fr)) lets long facts truncate instead of widening the card past a phone screen.
    className={cn(dark ? "flex w-full snap-x gap-2 overflow-x-auto pb-1" : "mt-3 grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2", className)}>
    {cards.map(card => {
      const Icon = ICONS[card.kind];
      return <li key={card.link} className={cn("min-w-0", dark && "w-60 shrink-0 snap-start")}>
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

type Column = {label: string; value: (card: RecordCard) => string | null; className?: string};

const TABLES: Array<{kinds: RecordCardKind[]; label: string; columns: Column[]}> = [
  {kinds: ["listing", "property"], label: "Properties", columns: [
    {label: "Type", value: card => card.fields.type ?? null},
    {label: "Beds", value: card => card.fields.beds ?? null},
    {label: "Location", value: card => card.fields.location ?? null},
    {label: "Project", value: card => card.fields.project ?? null},
    {label: "Status", value: card => card.fields.status ?? null},
    {label: "Price", value: card => card.price, className: "text-right tabular-nums font-medium"},
  ]},
  {kinds: ["project"], label: "Projects", columns: [
    {label: "Developer", value: card => card.fields.developer ?? null},
    {label: "Location", value: card => card.fields.location ?? null},
    {label: "Construction", value: card => card.fields.status ?? null},
    {label: "Starting price", value: card => card.price, className: "text-right tabular-nums font-medium"},
  ]},
  {kinds: ["lead"], label: "Leads", columns: [
    {label: "Stage", value: card => card.fields.status ?? null},
    {label: "Wants", value: card => card.fields.type ?? null},
    {label: "Location", value: card => card.fields.location ?? null},
    {label: "Budget", value: card => card.price, className: "text-right tabular-nums"},
  ]},
  {kinds: ["deal"], label: "Deals", columns: [
    {label: "Stage", value: card => card.fields.status ?? null},
    {label: "Kind", value: card => card.fields.type ?? null},
    {label: "Property", value: card => card.fields.location ?? null},
    {label: "Price", value: card => card.price, className: "text-right tabular-nums"},
  ]},
];

/**
 * The records of an answer as tables (one per record type) on wider screens,
 * and as compact cards on phones. Each name opens the record's own page.
 */
export function RecordTables({cards}: {cards: RecordCard[]}) {
  if (!cards.length) return null;
  return <div className="mt-3 min-w-0" data-testid="copilot-record-tables">
    <RecordCards cards={cards} className="mt-0 md:hidden" />
    <div className="hidden space-y-3 md:block">
      {TABLES.map(table => {
        const rows = cards.filter(card => table.kinds.includes(card.kind));
        if (!rows.length) return null;
        return <div key={table.label} className="overflow-x-auto rounded-lg border">
          <table className="w-full text-sm">
            <caption className="sr-only">{table.label} in this answer</caption>
            <thead className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="px-3 py-2 font-medium">{table.label === "Properties" ? "Unit" : table.label.slice(0, -1)}</th>
                {table.columns.map(column => <th key={column.label} scope="col" className={cn("px-3 py-2 font-medium", column.className?.includes("text-right") && "text-right")}>{column.label}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.map(card => <tr key={card.link} className="hover:bg-muted/30">
                <td className="max-w-64 px-3 py-2"><Link href={card.link} className="block truncate font-medium text-primary hover:underline" title={card.title}>{card.title}</Link></td>
                {table.columns.map(column => <td key={column.label} className={cn("px-3 py-2 whitespace-nowrap text-muted-foreground", column.className && cn(column.className, "text-foreground"))}>{column.value(card) ?? "—"}</td>)}
              </tr>)}
            </tbody>
          </table>
        </div>;
      })}
    </div>
  </div>;
}
