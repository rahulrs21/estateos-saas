import { z } from "zod";
import type { AiToolName } from "./definitions";

/**
 * Records found while answering (typed or spoken). They are built only from
 * the presented tool data Claude already receives, which is an allowlist
 * without contact details or notes, and they carry a short subset of it: a
 * title, a few labelled facts, a price label and the record's own link.
 * Nothing here queries data; permissions were applied when the tool ran.
 * They are saved with the answer, so the conversation shows them again later
 * as a table.
 */

export type RecordCardKind = "property" | "listing" | "project" | "lead" | "deal";

export interface RecordCardFields {
  /** Property type (listings, properties) or what the lead wants (buy/rent). */
  type?: string | null;
  beds?: string | null;
  location?: string | null;
  project?: string | null;
  developer?: string | null;
  /** Availability (properties), construction (projects), pipeline stage (leads) or deal stage. A deal's `location` is its property. */
  status?: string | null;
}

export interface RecordCard {
  kind: RecordCardKind;
  id: string;
  title: string;
  /** The facts on one line, for compact cards. */
  subtitle: string | null;
  /** Price, starting price or budget, already formatted with its currency. */
  price: string | null;
  link: string;
  /** Listings only: the property behind it, so the phone app can show its photo. */
  propertyId?: string;
  fields: RecordCardFields;
}

/** Most records kept with one answer. */
export const MAX_RECORD_CARDS = 10;

type Obj = Record<string, unknown>;
const isObj = (value: unknown): value is Obj => Boolean(value) && typeof value === "object" && !Array.isArray(value);
const str = (value: unknown, max = 140) => typeof value === "string" && value.trim() ? value.trim().slice(0, max) : null;
const num = (value: unknown) => typeof value === "number" && Number.isFinite(value) ? value : null;
const LINK = /^\/(properties|listings|projects|leads|deals)\/[0-9a-f-]{36}$/;
const link = (value: unknown) => typeof value === "string" && LINK.test(value) ? value : null;

function place(location: unknown) {
  if (!isObj(location)) return null;
  return [str(location.community, 60) ?? str(location.area, 60), str(location.emirate, 40)].filter(Boolean).join(", ") || null;
}
const facts = (...parts: Array<string | null | undefined>) => parts.filter(Boolean).join(" · ") || null;
const beds = (value: unknown) => { const count = num(value); return count == null ? null : count === 0 ? "Studio" : `${count} bed`; };
const price = (value: unknown) => isObj(value) ? str(value.display, 40) : null;

function card(kind: RecordCardKind, id: unknown, title: string | null, fields: RecordCardFields, priceText: string | null, href: unknown): RecordCard | null {
  const safeLink = link(href);
  const safeId = str(id, 36);
  if (!safeLink || !safeId || !title) return null;
  const subtitle = kind === "project" ? facts(fields.developer, fields.location, fields.status)
    : kind === "lead" || kind === "deal" ? facts(fields.status, fields.type, fields.location)
    : facts(fields.beds, fields.type, fields.location, fields.project, fields.status);
  return {kind, id: safeId, title, subtitle, price: priceText, link: safeLink, fields};
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
/** A listing's card, naming its property when the tool data does. */
function ofProperty(listing: RecordCard | null, property: Obj): RecordCard | null {
  const id = str(property.id, 36);
  return listing && id && UUID.test(id) ? {...listing, propertyId: id} : listing;
}

function propertyCard(row: Obj) {
  const project = isObj(row.project) ? str(row.project.name, 80) : str(row.project, 80);
  return card("property", row.id, str(row.reference, 80) ?? "Property",
    {beds: beds(row.bedrooms), type: str(row.type, 40), location: place(row.location), project, status: str(row.availability, 30)}, price(row.referencePrice), row.link);
}

function listingCard(row: Obj) {
  const property = isObj(row.property) ? row.property : {};
  return ofProperty(card("listing", row.listingId, str(row.title, 120) ?? str(row.listingReference, 80) ?? "Listing",
    {beds: beds(property.bedrooms), type: str(property.type, 40), location: place(property.location), project: str(property.project, 80), status: str(row.status, 30)}, price(row.price), row.listingLink), property);
}

function projectCard(row: Obj) {
  const starting = price(row.startingPrice);
  return card("project", row.id, str(row.name, 120) ?? "Project",
    {developer: str(row.developer, 80), location: place(row.location), status: str(row.construction, 40) ?? str(row.status, 40)}, starting ? `From ${starting}` : null, row.link);
}

function leadCard(row: Obj) {
  const budget = isObj(row.budget) ? [str(row.budget.from, 30), str(row.budget.to, 30)].filter(Boolean).join(" – ") || null : null;
  return card("lead", row.id, str(row.name, 120) ?? "Lead",
    {status: str(row.stage, 60) ?? str(row.status, 40), type: str(row.wants, 20), location: str(row.preferredLocation, 60)}, budget, row.link);
}

function dealCard(row: Obj) {
  return card("deal", row.id, facts(str(row.reference, 20), str(row.client, 110)) ?? "Deal",
    {status: str(row.status, 20) === "Open" ? str(row.stage, 60) : str(row.status, 60), type: str(row.kind, 40), location: str(row.property, 110)}, price(row.price), row.link);
}

function matchCard(row: Obj) {
  const listing = isObj(row.listing) ? row.listing : {};
  const property = isObj(row.property) ? row.property : {};
  return ofProperty(card("listing", listing.id, str(listing.title, 120) ?? str(property.reference, 80) ?? "Listing",
    {beds: beds(property.bedrooms), type: str(property.type, 40), location: place(property.location), project: str(property.project, 80)}, price(listing.price), listing.link), property);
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
    case "searchDeals": cards = list(data.results).map(dealCard); break;
    case "getDealDetails": cards = [dealCard(data)]; break;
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

/** Installed phone apps refuse a conversation that holds a kind of card they do not know, so they get deals in the answer's text only. */
export type PhoneRecordCard = RecordCard & {kind: Exclude<RecordCardKind, "deal">};
export const phoneRecordCards = (cards: RecordCard[]) => cards.filter((item): item is PhoneRecordCard => item.kind !== "deal");

// --- Saved with the answer ----------------------------------------------------

const text = (max: number) => z.string().max(max).nullable().optional().transform(value => value ?? null);
const storedCardSchema = z.object({
  kind: z.enum(["property", "listing", "project", "lead", "deal"]),
  id: z.string().min(1).max(36),
  title: z.string().min(1).max(140),
  subtitle: text(400),
  price: text(80),
  link: z.string().regex(LINK),
  propertyId: z.string().regex(UUID).optional(),
  fields: z.object({type: text(40), beds: text(20), location: text(110), project: text(80), developer: text(80), status: text(60)}).partial().default({}),
});

/** The records saved with an answer, as JSON text; null when there are none. */
export function serializeRecordCards(cards: RecordCard[]) {
  return cards.length ? JSON.stringify(cards.slice(0, MAX_RECORD_CARDS)) : null;
}

/** Saved records, re-checked on the way out: anything malformed (or not an internal record link) is dropped. */
export function parseRecordCards(value: string | null | undefined): RecordCard[] {
  if (!value) return [];
  let raw: unknown;
  try { raw = JSON.parse(value); } catch { return []; }
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, MAX_RECORD_CARDS).flatMap(item => {
    const parsed = storedCardSchema.safeParse(item);
    return parsed.success ? [parsed.data as RecordCard] : [];
  });
}
