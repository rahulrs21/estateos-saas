"use client";

import Link from "next/link";
import { useId, useRef, useState, type ReactNode } from "react";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/*
 * The inventory lists' search and filters (developers, projects, properties, listings): one quiet row, a rounded search
 * field and, where a list has more filters, a Filters button showing how many are set. The other filters open in a
 * compact panel below, the same on phones and desktops. It is a plain GET form, so a search is a shareable address and
 * works without JavaScript; the server matches any part of the record's useful fields.
 */

/** The select style inside the filters panel. */
export const filterSelectClass = "h-9 w-full min-w-0 rounded-lg border border-input bg-background px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30";
export const filterInputClass = "h-9 w-full min-w-0 rounded-lg border border-input bg-background px-2.5 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30";

/** One filter in the panel, with its label above. */
export function FilterField({ label, htmlFor, children }: { label: string; htmlFor: string; children: ReactNode }) {
  return <div className="min-w-0 space-y-1"><label htmlFor={htmlFor} className="text-xs font-medium text-muted-foreground">{label}</label>{children}</div>;
}

export function InventoryFilterBar({ action, search, placeholder, label, activeFilters = 0, clearHref, hidden = {}, children }: {
  action: string; search: string; placeholder: string; label: string;
  /** How many filters other than the search are set (shown on the Filters button). */ activeFilters?: number;
  /** Where "Clear all" goes (the list with nothing set). */ clearHref?: string;
  /** Values kept across a search, such as the view. */ hidden?: Record<string, string | null | undefined>;
  /** The other filters; without them only the search is shown. */ children?: ReactNode;
}) {
  const id = useId();
  const form = useRef<HTMLFormElement>(null);
  const [text, setText] = useState(search);
  const [open, setOpen] = useState(false);
  const panel = Boolean(children);
  function clear() {
    setText("");
    // A search already applied is cleared from the results too.
    if (search) queueMicrotask(() => form.current?.requestSubmit());
  }
  return <form ref={form} action={action} method="get" role="search" className="space-y-2" data-testid="inventory-filter-bar">
    {Object.entries(hidden).map(([name, value]) => value ? <input key={name} type="hidden" name={name} value={value} /> : null)}
    <div className="flex items-center gap-2">
      <div className="relative min-w-0 flex-1">
        <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <input type="search" name="search" value={text} onChange={event => setText(event.target.value)} aria-label={label} placeholder={placeholder} maxLength={120} enterKeyHint="search" autoComplete="off"
          className="h-10 w-full rounded-full border border-input bg-background pr-9 pl-10 text-sm shadow-xs outline-none transition-shadow placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 [&::-webkit-search-cancel-button]:appearance-none" />
        {text && <button type="button" onClick={clear} aria-label="Clear the search" className="absolute top-1/2 right-2 flex size-6 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground">
          <X className="size-3.5" aria-hidden="true" /></button>}
      </div>
      {panel && <Button type="button" variant={open || activeFilters ? "secondary" : "outline"} className="h-10 shrink-0 rounded-full px-3 sm:px-4" aria-expanded={open} aria-controls={`${id}-filters`} onClick={() => setOpen(value => !value)}>
        <SlidersHorizontal aria-hidden="true" /><span className="hidden sm:inline">Filters</span>
        {activeFilters > 0 && <span className="flex size-5 items-center justify-center rounded-full bg-primary text-[11px] font-semibold text-primary-foreground" aria-label={`${activeFilters} set`}>{activeFilters}</span>}
      </Button>}
      {/* Enter in the search field submits (also when the panel's fields are part of the form). */}
      <button type="submit" className="sr-only" tabIndex={-1}>Search</button>
    </div>
    {panel && <div id={`${id}-filters`} hidden={!open} className="rounded-2xl border bg-card p-3 shadow-xs sm:p-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{children}</div>
      <div className="mt-3 flex items-center justify-end gap-2 border-t pt-3">
        {clearHref && (activeFilters > 0 || search) && <Link href={clearHref} className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}>Clear all</Link>}
        <Button type="submit" size="sm">Show results</Button>
      </div>
    </div>}
  </form>;
}
