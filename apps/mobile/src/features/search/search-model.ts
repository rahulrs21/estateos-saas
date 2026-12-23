import type { MobileContact, MobileInventoryItem, MobileLeadSummary } from "@estateos/shared/mobile";

import type { InventoryFilters } from "@/api/inventory";

/*
 * One search across leads, contacts and properties. The three lists the app already reads answer it
 * (each with the server's own rules on who sees what); this puts their answers in one list. Pure,
 * so tests cover it without rendering.
 */

export type SearchKind = "leads" | "contacts" | "properties";
export type SearchScopeChoice = "all" | SearchKind;

/** Shorter terms match too much to be useful, so nothing is asked for. */
export const SEARCH_MIN = 2;
/** The longest search the server's lists accept. */
export const SEARCH_MAX = 120;
/** How many of each kind show under All; the kind's own pill shows the rest. */
export const SEARCH_PREVIEW = 3;

export const SEARCH_KINDS: { kind: SearchKind; title: string }[] = [
  { kind: "leads", title: "Leads" },
  { kind: "contacts", title: "Contacts" },
  { kind: "properties", title: "Properties" },
];

/** Every property whatever its status: someone searching for a reference wants to find it, sold or not. */
export const propertySearch = (search: string): InventoryFilters => ({ view: "properties", search, propertyStatus: null, listingStatus: null });

/** What one list answered. `hidden`: the server does not let this member read that list. */
export interface SearchSource<T> {
  items: readonly T[];
  total: number | null;
  loading: boolean;
  error: string | null;
  hidden: boolean;
}

export interface SearchSources {
  leads: SearchSource<MobileLeadSummary>;
  contacts: SearchSource<MobileContact>;
  properties: SearchSource<MobileInventoryItem>;
}

export type SearchListItem =
  | { type: "header"; key: string; kind: SearchKind; title: string; total: number | null; more: boolean }
  | { type: "loading"; key: string; kind: SearchKind }
  | { type: "error"; key: string; kind: SearchKind; message: string }
  | { type: "lead"; key: string; lead: MobileLeadSummary }
  | { type: "contact"; key: string; contact: MobileContact }
  | { type: "property"; key: string; property: MobileInventoryItem };

function rowsOf(kind: SearchKind, sources: SearchSources, limit: number): SearchListItem[] {
  switch (kind) {
    case "leads": return sources.leads.items.slice(0, limit).map(lead => ({ type: "lead", key: `lead:${lead.id}`, lead }));
    case "contacts": return sources.contacts.items.slice(0, limit).map(contact => ({ type: "contact", key: `contact:${contact.id}`, contact }));
    case "properties": return sources.properties.items.slice(0, limit).map(property => ({ type: "property", key: `property:${property.id}`, property }));
  }
}

/**
 * Under All: the first few of each kind, always in the same order, so an answer that arrives late
 * fills its own place instead of pushing the others around. A kind with no match is left out; one
 * that failed says so without hiding the rest. Under one kind: all of it, without a title.
 */
export function searchListItems(choice: SearchScopeChoice, sources: SearchSources): SearchListItem[] {
  if (choice !== "all") {
    const source = sources[choice];
    if (source.error && !source.items.length) return [{ type: "error", key: `error:${choice}`, kind: choice, message: source.error }];
    return rowsOf(choice, sources, Infinity);
  }
  return SEARCH_KINDS.flatMap(({ kind, title }): SearchListItem[] => {
    const source = sources[kind];
    if (source.hidden) return [];
    const rows = rowsOf(kind, sources, SEARCH_PREVIEW);
    if (!rows.length && !source.loading && !source.error) return [];
    const total = rows.length ? source.total : null;
    const header: SearchListItem = { type: "header", key: `header:${kind}`, kind, title, total, more: (total ?? 0) > rows.length };
    if (rows.length) return [header, ...rows];
    return [header, source.loading ? { type: "loading", key: `loading:${kind}`, kind } : { type: "error", key: `error:${kind}`, kind, message: source.error! }];
  });
}

/** Whether the chosen lists have all answered and none has anything. */
export function nothingFound(choice: SearchScopeChoice, sources: SearchSources): boolean {
  const kinds = choice === "all" ? SEARCH_KINDS.map(item => item.kind) : [choice];
  return kinds.every(kind => {
    const source = sources[kind];
    return source.hidden || (!source.loading && !source.error && source.items.length === 0);
  });
}
