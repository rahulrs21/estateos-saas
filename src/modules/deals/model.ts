import { moneyInput, parseMoney } from "../campaigns/model";
import { DOCUMENT_LABELS, type DocumentItem } from "./document-items";

/*
 * The rules of a deal (docs/DEALS_PLAN.md): the stages of each type, which moves are allowed, and what a move does to
 * the lead, the property and its listings. No database, React or Next.js here, so every rule is tested on its own.
 */

export const DEAL_TYPES = ["OFF_PLAN_SALE", "READY_SALE", "RENTAL"] as const;
export type DealType = (typeof DEAL_TYPES)[number];
export const DEAL_TYPE_LABELS: Record<DealType, string> = { OFF_PLAN_SALE: "Off-plan sale", READY_SALE: "Ready property sale", RENTAL: "Rental" };

export const DEAL_STAGES = ["OFFER", "RESERVED", "SPA_SIGNED", "OQOOD_REGISTERED", "FORM_F_SIGNED", "NOC_RECEIVED", "TRANSFERRED", "CONTRACT_SIGNED", "EJARI_REGISTERED"] as const;
export type DealStage = (typeof DEAL_STAGES)[number];
export const DEAL_STAGE_LABELS: Record<DealStage, string> = {
  OFFER: "Offer", RESERVED: "Reserved", SPA_SIGNED: "SPA signed", OQOOD_REGISTERED: "Registered (Oqood)", FORM_F_SIGNED: "Form F signed",
  NOC_RECEIVED: "NOC received", TRANSFERRED: "Transferred", CONTRACT_SIGNED: "Contract signed", EJARI_REGISTERED: "Ejari registered",
};
/** The fixed stages of each type, in order. The last one is reached only by winning the deal. */
export const STAGES_BY_TYPE: Record<DealType, readonly DealStage[]> = {
  OFF_PLAN_SALE: ["OFFER", "RESERVED", "SPA_SIGNED", "OQOOD_REGISTERED"],
  READY_SALE: ["OFFER", "FORM_F_SIGNED", "NOC_RECEIVED", "TRANSFERRED"],
  RENTAL: ["OFFER", "CONTRACT_SIGNED", "EJARI_REGISTERED"],
};
export const lastStage = (type: DealType) => STAGES_BY_TYPE[type][STAGES_BY_TYPE[type].length - 1]!;
/** The stages an open deal can stand in: every one but the last. */
export const openStages = (type: DealType) => STAGES_BY_TYPE[type].slice(0, -1);

export const DEAL_STATUSES = ["OPEN", "WON", "LOST"] as const;
export type DealStatus = (typeof DEAL_STATUSES)[number];
export const DEAL_STATUS_LABELS: Record<DealStatus, string> = { OPEN: "Open", WON: "Won", LOST: "Fell through" };

export const DEAL_PARTY_ROLES = ["BUYER", "SELLER", "LANDLORD", "TENANT", "PARTNER_BROKER", "DEVELOPER", "OTHER"] as const;
export type DealPartyRole = (typeof DEAL_PARTY_ROLES)[number];
export const DEAL_PARTY_LABELS: Record<DealPartyRole, string> = {
  BUYER: "Buyer", SELLER: "Seller", LANDLORD: "Landlord", TENANT: "Tenant", PARTNER_BROKER: "Partner broker", DEVELOPER: "Developer", OTHER: "Other",
};
export const MAX_PARTIES = 12;

export const DEAL_LOST_REASONS = ["CLIENT_WITHDREW", "FINANCE_REFUSED", "PRICE_NOT_AGREED", "OWNER_WITHDREW", "CHOSE_OTHER_PROPERTY", "PAPERWORK", "OTHER"] as const;
export type DealLostReason = (typeof DEAL_LOST_REASONS)[number];
export const DEAL_LOST_LABELS: Record<DealLostReason, string> = {
  CLIENT_WITHDREW: "Client withdrew", FINANCE_REFUSED: "Mortgage or finance refused", PRICE_NOT_AGREED: "Price not agreed", OWNER_WITHDREW: "Owner or developer withdrew",
  CHOSE_OTHER_PROPERTY: "Client chose another property", PAPERWORK: "Paperwork or approval problem", OTHER: "Other",
};

export const DEAL_EVENT_KINDS = ["CREATED", "TERMS_CHANGED", "STAGE_CHANGED", "WIN_REQUESTED", "WIN_DECLINED", "WON", "LOST", "REOPENED", "AGENT_CHANGED", "PARTY_ADDED", "PARTY_REMOVED", "NOTE", "DOCUMENT_ADDED", "DOCUMENT_REMOVED", "DOCUMENT_RESTORED", "DOCUMENT_DELETED", "CHECKLIST_CHANGED"] as const;
export type DealEventKind = (typeof DEAL_EVENT_KINDS)[number];

export type MemberRole = "OWNER" | "ADMIN" | "MANAGER" | "AGENT";
export const managesDeals = (role: string) => role === "OWNER" || role === "ADMIN";

/** What people call a deal: "D-4F2A91C0", from its ID, so it never repeats within reason and needs no counter. */
export const dealReference = (id: string) => `D-${id.replaceAll("-", "").slice(0, 8).toUpperCase()}`;

/* ---- Money ---------------------------------------------------------------------------------------------------- */

/** AED 10 billion in fils: far above any deal, and safely inside whole-number arithmetic. */
export const MAX_PRICE_MINOR = 1_000_000_000_000;
/** "2,000,000" or "2000000.50" to whole fils; null when it is not an amount. */
export function parsePrice(value: unknown): number | null {
  const minor = parseMoney(value);
  return minor === null || minor < 0 || minor > MAX_PRICE_MINOR ? null : minor;
}
export const priceInput = moneyInput;
/** "AED 2,000,000", with fils only when there are any. */
export function formatPrice(minor: number, currency = "AED") {
  const whole = minor % 100 === 0;
  return `${currency} ${new Intl.NumberFormat("en-US", { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 }).format(minor / 100)}`;
}
const COMPACT = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 2 });
/** "AED 2.4M", for narrow cards and column totals. */
export const shortPrice = (minor: number, currency = "AED") => `${currency} ${COMPACT.format(minor / 100)}`;

/* ---- Moves ---------------------------------------------------------------------------------------------------- */

export type LeadState = { status: string; archived: boolean };
/** The deal's inventory property as it is now, or null when the property was typed in. */
export type PropertyState = { status: string; archived: boolean };
export type ListingState = { id: string; purpose: "SALE" | "RENT"; status: string };
export type DealState = {
  type: DealType; stage: DealStage; status: DealStatus;
  /** This deal reserved (or sold) the property, so it is this deal that gives it back. */
  propertyHeld: boolean; heldListingIds: string[];
  /** Closing this deal is what made the lead Won or Lost, so reopening it takes that back. */
  leadClosed: boolean;
};
export type DealMove =
  | { kind: "STAGE"; stage: DealStage }
  | { kind: "WIN" }
  | { kind: "LOSE"; loseLead: boolean }
  | { kind: "REOPEN" };

/** Everything one move changes. The database applies all of it together, or nothing. */
export type DealPlan = {
  status: DealStatus; stage: DealStage; propertyHeld: boolean; heldListingIds: string[]; leadClosed: boolean;
  lead: { from: string; to: "NEGOTIATION" | "WON" | "LOST" } | null;
  property: { from: string; to: string } | null;
  listings: { ids: string[]; from: string; to: string } | null;
  /** Someone changed the property by hand while the deal held it: its status now, which the move leaves alone. */
  propertyLeftAs: string | null;
};
export type Refusal = { refused: string };
export const isRefusal = (value: object): value is Refusal => "refused" in value;

const PROPERTY_LABELS: Record<string, string> = { DRAFT: "a draft", AVAILABLE: "Available", RESERVED: "Reserved", SOLD: "Sold", RENTED: "Rented", INACTIVE: "Inactive" };
export const propertyStatusLabel = (status: string) => PROPERTY_LABELS[status] ?? status;
const purposeOf = (type: DealType) => type === "RENTAL" ? "RENT" : "SALE";
const closedPropertyStatus = (type: DealType) => type === "RENTAL" ? "RENTED" : "SOLD";
export const LEAD_CLOSED = ["WON", "CONVERTED", "LOST"];

/** The most listings one deal can put under offer: the database writes one history line for each. */
export const MAX_HELD_LISTINGS = 4;

/** Whether a deal can start from this lead, and whether the lead then moves to Negotiation. */
export function planCreate(lead: LeadState): { lead: DealPlan["lead"] } | Refusal {
  if (lead.archived) return { refused: "This lead is archived, so a deal cannot be created from it." };
  if (lead.status === "LOST") return { refused: "This lead is Lost. Create a new lead for this client first." };
  const stays = ["NEGOTIATION", "WON", "CONVERTED"].includes(lead.status);
  return { lead: stays ? null : { from: lead.status, to: "NEGOTIATION" } };
}

/**
 * What a move does, from how things are now. The database checks every "from" again as it writes, so a colleague's
 * change in between stops the move instead of being overwritten.
 */
export function planMove(deal: DealState, move: DealMove, now: { lead: LeadState; property: PropertyState | null; listings: ListingState[]; otherOpenDeals: number; otherWonDeals: number }): DealPlan | Refusal {
  const same: DealPlan = { status: deal.status, stage: deal.stage, propertyHeld: deal.propertyHeld, heldListingIds: deal.heldListingIds, leadClosed: deal.leadClosed, lead: null, property: null, listings: null, propertyLeftAs: null };
  const { lead, property } = now;
  const held = now.listings.filter(listing => deal.heldListingIds.includes(listing.id));
  /** Moves the property and its listings, only where they are still as this deal left them. */
  const change = (from: string, to: string, listingFrom: string, listingTo: string): Pick<DealPlan, "property" | "listings" | "propertyLeftAs"> => {
    const ids = held.filter(listing => listing.status === listingFrom).map(listing => listing.id);
    const asLeft = property?.status === from && !property.archived;
    return {
      property: asLeft ? { from, to } : null,
      listings: ids.length ? { ids, from: listingFrom, to: listingTo } : null,
      propertyLeftAs: property && !asLeft && property.status !== to ? property.status : null,
    };
  };
  const release = () => deal.propertyHeld ? { ...change("RESERVED", "AVAILABLE", "UNDER_OFFER", "ACTIVE"), propertyHeld: false, heldListingIds: [] } : {};

  if (move.kind === "REOPEN") {
    if (deal.status === "OPEN") return { refused: "This deal is already open." };
    const reopenLead = deal.leadClosed && !lead.archived && !(deal.status === "WON" && now.otherWonDeals > 0) && lead.status === deal.status;
    const plan = { ...same, status: "OPEN" as const, leadClosed: false, lead: reopenLead ? { from: lead.status, to: "NEGOTIATION" as const } : null };
    // A deal that fell through gave its property back, so it starts again at Offer and reserves it once more from there.
    if (deal.status === "LOST") return { ...plan, stage: "OFFER" };
    const stages = openStages(deal.type), closed = closedPropertyStatus(deal.type);
    return { ...plan, stage: stages[stages.length - 1]!, ...(deal.propertyHeld ? change(closed, "RESERVED", closed, "UNDER_OFFER") : {}) };
  }

  if (deal.status !== "OPEN") return { refused: "This deal is closed. An owner or administrator can reopen it." };

  if (move.kind === "STAGE") {
    if (!STAGES_BY_TYPE[deal.type].includes(move.stage)) return { refused: "Choose a stage of this kind of deal." };
    if (move.stage === lastStage(deal.type)) return { refused: "The last stage is reached by marking the deal won." };
    if (move.stage === deal.stage) return { refused: "The deal is already in this stage." };
    const plan = { ...same, stage: move.stage };
    if (move.stage === "OFFER") return { ...plan, ...release() };
    if (deal.stage !== "OFFER" || !property) return plan;
    // Leaving Offer reserves the unit. It must be free now, so one unit is never promised to two clients.
    if (property.archived) return { refused: "This property is archived. Choose another property, or type it in." };
    if (property.status !== "AVAILABLE") return { refused: `This property is ${propertyStatusLabel(property.status)}, so it cannot be reserved for this deal. Set it to Available first, or choose another property.` };
    const ids = now.listings.filter(listing => listing.status === "ACTIVE" && listing.purpose === purposeOf(deal.type)).map(listing => listing.id);
    if (ids.length > MAX_HELD_LISTINGS) return { refused: `This property has more than ${MAX_HELD_LISTINGS} active listings of the same kind. Pause the extra ones first.` };
    return { ...plan, propertyHeld: true, heldListingIds: ids, property: { from: "AVAILABLE", to: "RESERVED" }, listings: ids.length ? { ids, from: "ACTIVE", to: "UNDER_OFFER" } : null };
  }

  if (move.kind === "WIN") {
    if (deal.stage === "OFFER") return { refused: "Move the deal past Offer before marking it won." };
    const closed = closedPropertyStatus(deal.type), leadWon = lead.archived || lead.status === "WON" || lead.status === "CONVERTED";
    return {
      ...same, status: "WON", stage: lastStage(deal.type), leadClosed: !leadWon, lead: leadWon ? null : { from: lead.status, to: "WON" },
      ...(deal.propertyHeld ? change("RESERVED", closed, "UNDER_OFFER", closed) : {}),
    };
  }

  const loseLead = move.loseLead && !lead.archived && !LEAD_CLOSED.includes(lead.status);
  if (loseLead && now.otherOpenDeals > 0) return { refused: "This lead has another open deal, so it cannot be marked Lost yet." };
  return { ...same, status: "LOST", leadClosed: loseLead, lead: loseLead ? { from: lead.status, to: "LOST" } : null, ...release() };
}

/* ---- History -------------------------------------------------------------------------------------------------- */

const text = (value: unknown) => typeof value === "string" && value ? value : null;
const amount = (value: unknown) => typeof value === "number" && Number.isFinite(value) ? formatPrice(value) : null;
const stageName = (value: unknown) => DEAL_STAGE_LABELS[value as DealStage] ?? null;
const paper = (value: unknown) => DOCUMENT_LABELS[value as DocumentItem] ? `${DOCUMENT_LABELS[value as DocumentItem]}.` : null;
const TERM_LABELS: Record<string, string> = { type: "type", property: "property", price: "price", deposit: "deposit", completion: "expected completion", notes: "notes" };

/** The heading and one line of detail for each history entry. */
export function describeEvent(event: { kind: DealEventKind; metadata: Record<string, unknown> }): { title: string; detail: string | null } {
  const { kind, metadata: m } = event;
  const property = text(m.propertyLeftAs) ? `The property was left ${propertyStatusLabel(String(m.propertyLeftAs))}, because someone changed it by hand.`
    : text(m.propertyTo) ? `The property is now ${propertyStatusLabel(String(m.propertyTo))}.` : null;
  const lines = (...parts: (string | null)[]) => parts.filter(Boolean).join(" ") || null;
  switch (kind) {
    case "CREATED": return { title: "Deal created", detail: amount(m.price) };
    case "TERMS_CHANGED": {
      const names = Array.isArray(m.changed) ? m.changed.map(key => TERM_LABELS[String(key)]).filter(Boolean) : [];
      const price = amount(m.priceFrom) && amount(m.price) ? `Price ${amount(m.priceFrom)} → ${amount(m.price)}.` : null;
      return { title: "Terms changed", detail: lines(names.length ? `Changed: ${names.join(", ")}.` : null, price) };
    }
    case "STAGE_CHANGED": return { title: `Moved to ${stageName(m.to) ?? "another stage"}`, detail: lines(stageName(m.from) && `From ${stageName(m.from)}.`, property) };
    case "WIN_REQUESTED": return { title: "Asked for approval to mark it won", detail: null };
    case "WIN_DECLINED": return { title: "Approval declined", detail: null };
    case "WON": return { title: "Deal won", detail: property };
    case "LOST": return { title: "Deal fell through", detail: lines(DEAL_LOST_LABELS[m.reason as DealLostReason] ? `${DEAL_LOST_LABELS[m.reason as DealLostReason]}.` : null, property) };
    case "REOPENED": return { title: "Deal reopened", detail: lines(stageName(m.to) && `Back at ${stageName(m.to)}.`, property) };
    case "AGENT_CHANGED": return { title: "Responsible agent changed", detail: text(m.toName) && `Now ${m.toName}.` };
    case "PARTY_ADDED": case "PARTY_REMOVED": {
      const role = DEAL_PARTY_LABELS[m.role as DealPartyRole];
      return { title: kind === "PARTY_ADDED" ? "Person added" : "Person removed", detail: text(m.name) && (role ? `${m.name}, ${role.toLowerCase()}.` : `${m.name}.`) };
    }
    case "NOTE": return { title: "Note", detail: null };
    // The checklist item only. A file's name can say more about a client than a colleague should read here.
    case "DOCUMENT_ADDED": return { title: "Document added", detail: paper(m.item) };
    case "DOCUMENT_REMOVED": return { title: "Document removed", detail: paper(m.item) };
    case "DOCUMENT_RESTORED": return { title: "Document restored", detail: paper(m.item) };
    case "DOCUMENT_DELETED": return { title: "Document deleted for good", detail: paper(m.item) };
    case "CHECKLIST_CHANGED": return { title: m.notNeeded ? "Document marked not needed" : "Document needed again", detail: paper(m.item) };
  }
}
