import type { AiToolName } from "./definitions";

/**
 * Record cards shown under a Copilot answer (typed or spoken). They are built
 * only from the presented tool data Claude already receives, which is an
 * allowlist without contact details or notes, and they carry a short subset of
 * it: a title, one line of facts, a price label and the record's own link.
 * Nothing here queries data; permissions were applied when the tool ran.
 */

export type RecordCardKind = "property" | "listing" | "project" | "lead";

export interface RecordCard {
  kind: RecordCardKind;
  id: string;
  title: string;
  subtitle: string | null;
  price: string | null;
  link: string;
}

/** Most cards sent with one answer. */
export const MAX_RECORD_CARDS = 6;

type Obj = Record<string, unknown>;
const isObj = (value: unknown): value is Obj => Boolean(value) && typeof value === "object" && !Array.isArray(value);
const str = (value: unknown, max = 140) => typeof value === "string" && value.trim() ? value.trim().slice(0, max) : null;
const num = (value: unknown) => typeof value === "number" && Number.isFinite(value) ? value : null;
const LINK = /^\/(properties|listings|projects|leads)\/[0-9a-f-]{36}$/;
const link = (value: unknown) => typeof value === "string" && LINK.test(value) ? value : null;

function place(location: unknown) {
  if (!isObj(location)) return null;
  return [str(location.community, 60) ?? str(location.area, 60), str(location.emirate, 40)].filter(Boolean).join(", ") || null;
}
const facts = (...parts: Array<string | null>) => parts.filter(Boolean).join(" · ") || null;
const beds = (value: unknown) => { const count = num(value); return count == null ? null : count === 0 ? "Studio" : `${count} bed`; };
const price = (value: unknown) => isObj(value) ? str(value.display, 40) : null;

function card(kind: RecordCardKind, id: unknown, title: string | null, subtitle: string | null, priceText: string | null, href: unknown): RecordCard | null {
  const safeLink = link(href);
  const safeId = str(id, 36);
  if (!safeLink || !safeId || !title) return null;
  return {kind, id: safeId, title, subtitle, price: priceText, link: safeLink};
}

function propertyCard(row: Obj) {
  const project = isObj(row.project) ? str(row.project.name, 80) : str(row.project, 80);
  return card("property", row.id, str(row.reference, 80) ?? "Property",
    facts(beds(row.bedrooms), str(row.type, 40), place(row.location), project, str(row.availability, 30)), price(row.referencePrice), row.link);
}

function listingCard(row: Obj) {
  const property = isObj(row.property) ? row.property : {};
  return card("listing", row.listingId, str(row.title, 120) ?? str(row.listingReference, 80) ?? "Listing",
    facts(beds(property.bedrooms), str(property.type, 40), place(property.location), str(property.project, 80)), price(row.price), row.listingLink);
}

function projectCard(row: Obj) {
  return card("project", row.id, str(row.name, 120) ?? "Project",
    facts(str(row.developer, 80), place(row.location), str(row.construction, 40)), price(row.startingPrice) ? `From ${price(row.startingPrice)}` : null, row.link);
}

function leadCard(row: Obj) {
  const budget = isObj(row.budget) ? [str(row.budget.from, 30), str(row.budget.to, 30)].filter(Boolean).join(" – ") || null : null;
  return card("lead", row.id, str(row.name, 120) ?? "Lead",
    facts(str(row.stage, 60) ?? str(row.status, 40), str(row.wants, 20), str(row.preferredLocation, 60)), budget, row.link);
}

function matchCard(row: Obj) {
  const listing = isObj(row.listing) ? row.listing : {};
  const property = isObj(row.property) ? row.property : {};
  return card("listing", listing.id, str(listing.title, 120) ?? str(property.reference, 80) ?? "Listing",
    facts(beds(property.bedrooms), str(property.type, 40), place(property.location), str(property.project, 80)), price(listing.price), listing.link);
}

const list = (value: unknown) => Array.isArray(value) ? value.filter(isObj) : [];

/** Cards for one successful tool result. Tools without records (dashboard, qualification) give none. */
export function recordCardsFor(tool: AiToolName, data: unknown): RecordCard[] {
  if (!isObj(data)) return [];
  let cards: Array<RecordCard | null> = [];
  switch (tool) {
    case "searchProperties":
      cards = list(data.results).map(row => "listingId" in row ? listingCard(row) : propertyCard(row));
      break;
    case "getPropertyDetails": cards = [propertyCard(data)]; break;
    case "searchProjects": cards = list(data.results).map(projectCard); break;
    case "getProjectDetails": cards = data.ambiguous ? list(data.candidates).map(projectCard) : [projectCard(data)]; break;
    case "searchLeads": cards = list(data.results).map(leadCard); break;
    case "getLeadDetails": cards = [leadCard(data)]; break;
    case "getMatchingPropertiesForLead": cards = list(data.matches).map(matchCard); break;
    default: cards = [];
  }
  return cards.filter((item): item is RecordCard => item !== null).slice(0, MAX_RECORD_CARDS);
}

/** Merge cards from several tool calls: first seen wins, duplicates dropped, capped. */
export function mergeRecordCards(current: RecordCard[], next: RecordCard[]) {
  const seen = new Set(current.map(item => item.link));
  const merged = [...current];
  for (const item of next) {
    if (merged.length >= MAX_RECORD_CARDS) break;
    if (seen.has(item.link)) continue;
    seen.add(item.link);
    merged.push(item);
  }
  return merged;
}
