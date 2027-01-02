import { dealReference } from "../deals/model";
import { eventRecordKind, type RecordKind, type WebhookEvent } from "./model";

/*
 * The JSON the public API and webhooks send (docs/PUBLIC_API.md#records). One shape per record, built field by field
 * from the database row, so a new column is never exposed by accident.
 */

type Row = Record<string, unknown>;
const text = (value: unknown) => typeof value === "string" && value !== "" ? value : null;
const number = (value: unknown) => {
  const parsed = typeof value === "number" ? value : typeof value === "string" && value.trim() ? Number(value) : NaN;
  return Number.isFinite(parsed) ? parsed : null;
};
const agent = (row: Row) => text(row.agent_email) || text(row.agent_name) ? { name: text(row.agent_name), email: text(row.agent_email) } : null;

export function leadRecord(row: Row, appOrigin: string) {
  return {
    id: String(row.id), fullName: text(row.full_name), email: text(row.email), phone: text(row.phone), status: text(row.status), priority: text(row.priority),
    transactionType: text(row.transaction_type), propertyType: text(row.property_type), propertyInterest: text(row.property_interest), preferredLocation: text(row.preferred_location),
    bedrooms: text(row.bedroom_preference), budgetMin: number(row.budget_min), budgetMax: number(row.budget_max), currency: text(row.currency),
    source: text(row.source), channel: text(row.channel), campaign: text(row.campaign), branch: text(row.branch), agent: agent(row), contactId: text(row.contact_id),
    archived: row.archived === true, url: `${appOrigin}/leads/${String(row.id)}`, createdAt: text(row.created_at), updatedAt: text(row.updated_at),
  };
}
export function contactRecord(row: Row, appOrigin: string) {
  return {
    id: String(row.id), fullName: text(row.full_name), email: text(row.email), phone: text(row.phone), alternatePhone: text(row.alternate_phone),
    preferredLanguage: text(row.preferred_language), url: `${appOrigin}/contacts/${String(row.id)}`, createdAt: text(row.created_at), updatedAt: text(row.updated_at),
  };
}
export function listingRecord(row: Row, appOrigin: string) {
  return {
    id: String(row.id), reference: text(row.reference), title: text(row.title), description: text(row.description), purpose: text(row.purpose), marketType: text(row.market_type),
    status: text(row.status), price: number(row.price), currency: text(row.currency), rentalPeriod: text(row.rental_period), permitNumber: text(row.permit_number),
    property: {
      id: text(row.property_id), reference: text(row.property_reference), type: text(row.property_type), bedrooms: number(row.bedrooms), bathrooms: number(row.bathrooms),
      builtUpArea: number(row.built_up_area), areaUnit: text(row.area_unit), emirate: text(row.emirate), community: text(row.community), project: text(row.project),
    },
    agent: agent(row), archived: row.archived === true, url: `${appOrigin}/listings/${String(row.id)}`, createdAt: text(row.created_at), updatedAt: text(row.updated_at),
  };
}
export function viewingRecord(row: Row, appOrigin: string) {
  return {
    id: String(row.id), status: text(row.status), scheduledAt: text(row.scheduled_at), customerConfirmation: text(row.customer_confirmation), outcome: text(row.outcome),
    lead: { id: text(row.lead_id), fullName: text(row.lead_name), email: text(row.lead_email), phone: text(row.lead_phone), url: `${appOrigin}/leads/${String(row.lead_id)}` },
    property: { id: text(row.property_id), reference: text(row.property_reference), community: text(row.community) },
    agent: agent(row), createdAt: text(row.created_at),
  };
}
/** Never commission, deposits, documents, notes, the other people on the deal, or the client's phone and email (docs/DEALS_PLAN.md, D4.2). */
export function dealRecord(row: Row, appOrigin: string) {
  return {
    id: String(row.id), reference: dealReference(String(row.id)), type: text(row.type), status: text(row.status), stage: text(row.stage),
    price: number(row.price), currency: text(row.currency), expectedCompletion: text(row.expected_completion), lostReason: text(row.lost_reason),
    client: { leadId: text(row.lead_id), fullName: text(row.client_name) },
    property: { id: text(row.property_id), reference: text(row.property_reference), description: text(row.property_text) },
    agent: agent(row), url: `${appOrigin}/deals/${String(row.id)}`, closedAt: text(row.closed_at), createdAt: text(row.created_at), updatedAt: text(row.updated_at),
  };
}
const PRESENTERS: Record<RecordKind, (row: Row, appOrigin: string) => object> = { lead: leadRecord, contact: contactRecord, listing: listingRecord, viewing: viewingRecord, deal: dealRecord };
export const presentRecord = (kind: RecordKind, row: Row, appOrigin: string) => PRESENTERS[kind](row, appOrigin);

/** The status (and a deal's stage) before and after a change, when the event recorded them. Nothing else in an event's facts is sent. */
function statusChange(payload: unknown) {
  if (typeof payload !== "object" || payload === null) return null;
  const facts = payload as Row;
  if (!text(facts.previousStatus) || !text(facts.status)) return null;
  const status = { previousStatus: text(facts.previousStatus), status: text(facts.status) };
  return text(facts.previousStage) && text(facts.stage) ? { ...status, previousStage: text(facts.previousStage), stage: text(facts.stage) } : status;
}
export interface EventFacts { id: string; type: WebhookEvent; createdAt: string; payload?: unknown }
/** One webhook message. `id` stays the same for every retry, so the receiver can ignore a repeat. */
export function webhookMessage(event: EventFacts, row: Row, appOrigin: string) {
  const kind = eventRecordKind(event.type);
  return { id: event.id, type: event.type, createdAt: event.createdAt, change: statusChange(event.payload), data: { [kind]: presentRecord(kind, row, appOrigin) } };
}

export interface Cursor { at: string; id: string }
export const encodeCursor = (cursor: Cursor) => Buffer.from(JSON.stringify([cursor.at, cursor.id]), "utf8").toString("base64url");
export function decodeCursor(value: string): Cursor | null {
  try {
    const parsed: unknown = JSON.parse(Buffer.from(value, "base64url").toString("utf8"));
    if (!Array.isArray(parsed) || parsed.length !== 2) return null;
    const [at, id] = parsed as unknown[];
    if (typeof at !== "string" || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{6}Z$/.test(at) || !Number.isFinite(Date.parse(at))) return null;
    if (typeof id !== "string" || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id)) return null;
    return { at, id };
  } catch { return null; }
}
/** One page of rows read with one row more than asked, and the cursor for the next page (null on the last). */
export function pageOf(rows: Row[], limit: number) {
  const items = rows.slice(0, limit), last = items.at(-1);
  return { items, nextCursor: rows.length > limit && last ? encodeCursor({ at: String(last.created_at), id: String(last.id) }) : null };
}
