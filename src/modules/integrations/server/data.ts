import "server-only";

import * as sdk from "@dataconnect/admin-generated-integrations";
import { asServer, isAdministrator, isDuplicate, serverDataConnect, type Context } from "@/modules/communications/server/data";
import { WorkspaceError } from "@/modules/organizations/server/errors";
import { eventRecordKind, type WebhookEvent } from "../model";

/*
 * Database access for integrations (docs/INTEGRATIONS_PLAN.md). Every operation is server-only (NO_ACCESS): it receives
 * the company resolved from the session or the API key, and re-checks the member's role itself.
 */

export { sdk, asServer, isDuplicate, serverDataConnect };
export type { Context };
export type Row = Record<string, unknown>;

export function requireAdministrator(context: Context) {
  if (!isAdministrator(context)) throw new WorkspaceError("PERMISSION_DENIED", 403, "Only company owners and administrators can manage integrations.");
}
export const rowsOf = (value: unknown): Row[] => Array.isArray(value) ? value.filter((row): row is Row => typeof row === "object" && row !== null) : [];

/** The rows an event's record is built from: one record by its ID, or the newest ones for samples. */
export async function eventRows(organizationId: string, actorUid: string, event: WebhookEvent, scope: { id: string } | { newest: number }): Promise<Row[]> {
  const id = "id" in scope ? scope.id : null, limit = "id" in scope ? 1 : scope.newest;
  const base = { organizationId, actorUid, limit };
  switch (eventRecordKind(event)) {
    case "lead": return rowsOf((await asServer("ApiLeads", dc => sdk.apiLeads(dc, { ...base, leadId: id }))).leads);
    case "contact": return rowsOf((await asServer("ApiContacts", dc => sdk.apiContacts(dc, { ...base, contactId: id }))).contacts);
    case "listing": return rowsOf((await asServer("ApiListings", dc => sdk.apiListings(dc, { ...base, listingId: id }))).listings);
    case "viewing": return rowsOf((await asServer("ApiViewings", dc => sdk.apiViewings(dc, { ...base, viewingId: id, status: !id && event === "viewing.completed" ? "COMPLETED" : null }))).viewings);
    // The examples of a won deal are won deals.
    case "deal": return rowsOf((await asServer("ApiDeals", dc => sdk.apiDeals(dc, { ...base, dealId: id, status: id ? null : event === "deal.won" ? "WON" : event === "deal.lost" ? "LOST" : null }))).deals);
  }
}
