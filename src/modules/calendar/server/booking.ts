import "server-only";

import { randomUUID } from "node:crypto";
import { z } from "zod";
import { enforceRateLimit, requestClientIp } from "@/lib/rate-limit/server";
import { getAppOrigin } from "@/modules/auth/server/config";
import { idSchema, parseInput } from "@/modules/communications/server/validation";
import { listConversations } from "@/modules/inbox/server/conversations";
import { createReply } from "@/modules/inbox/server/outbound";
import { vaultKey } from "@/modules/inbox/vault";
import { WorkspaceError } from "@/modules/organizations/server/errors";
import { canonicalUuid } from "@/modules/organizations/server/identifiers";
import {
  BOOKING_DAYS, bookingAnswerSchema, bookingLinkSchema, bookingState, clientActionSchema, confirmedMessage, freeTimes, holdFor, inviteMessage, publicProperty, reminderWording, remindFor, spokenTime, type Span,
} from "../booking";
import { bookingLinkKey, bookingLinkValid, readBookingLinkKey } from "../booking-link";
import { DAY, HOUR, MINUTE, overlaps, viewingMinutes, workingWeek } from "../model";
import { propertyLabel } from "../redact";
import type { BookingView, PublicBooking } from "../types";
import { asServer, sdk, type Context } from "./data";

/*
 * Booking links (docs/CALENDAR_PLAN.md, "10B"). Members make a link and answer requests; clients use the signed link and have no
 * account. A wrong, expired or replaced link and a missing request all look the same.
 */

const iso = (time: number) => new Date(time).toISOString();
const BATCH = 50;
/** Stands for "no viewing" and "no contact" where an operation needs an ID; it matches nothing. */
const NONE = "00000000-0000-4000-8000-000000000000";

function serverKey() {
  const key = vaultKey();
  if (!key) throw new WorkspaceError("BOOKING_LINKS_UNAVAILABLE", 409, "This server can't make booking links yet: it has no encryption key (INBOX_TOKEN_ENCRYPTION_KEY).");
  return key;
}

// ---------------------------------------------------------------- members

type Row = Awaited<ReturnType<typeof leadRows>>[number];
const leadRows = async (context: Context, leadId: string) =>
  (await asServer("LeadViewingRequests", dc => sdk.leadViewingRequests(dc, { organizationId: context.organizationId, actorUid: context.request.user.uid, leadId }))).requests;

function view(row: Row, company: string, now = Date.now()): BookingView {
  const id = canonicalUuid(row.id), key = vaultKey(), state = bookingState(row, now), about = publicProperty(row.property), agent = row.membership.userProfile?.displayName || row.membership.email;
  const link = key && Date.parse(row.expiresAt) > now ? `${getAppOrigin()}/viewing/${bookingLinkKey(key, id, row.version)}` : null;
  const property = [about.title.toLowerCase(), about.place && `in ${about.place}`].filter(Boolean).join(" ");
  return {
    id, leadId: canonicalUuid(row.leadId), client: row.lead.fullName, propertyId: canonicalUuid(row.propertyId), property: propertyLabel(row.property), agentId: canonicalUuid(row.membershipId), agent,
    minutes: row.durationMinutes, link, expiresAt: row.expiresAt, step: state.step, time: state.time, booked: state.booked?.start ?? null, clientNote: row.clientNote ?? null, agentNote: row.agentNote ?? null, updatedAt: row.updatedAt,
    invite: link ? inviteMessage({ client: row.lead.fullName, property: `${property} with ${company}`, link }) : null,
    confirmation: state.booked ? confirmedMessage({ client: row.lead.fullName, property, time: state.booked.start, agent, link }) : null,
  };
}

/** The links of one lead. A manager has none, because they can't book. */
export async function leadBookings(context: Context, rawLeadId: string): Promise<BookingView[]> {
  if (context.membership.role === "MANAGER") return [];
  const leadId = parseInput(idSchema, rawLeadId);
  return (await leadRows(context, leadId)).map(row => view(row, context.organization.name));
}

/** The requests waiting for this person, shown above the calendar. */
export async function waitingBookings(context: Context): Promise<BookingView[]> {
  if (context.membership.role === "MANAGER") return [];
  const { requests } = await asServer("WaitingViewingRequests", dc => sdk.waitingViewingRequests(dc, { organizationId: context.organizationId, actorUid: context.request.user.uid }));
  return requests.map(row => view(row, context.organization.name));
}

async function onlyOne(context: Context, leadId: string, match: (row: Row) => boolean) {
  const row = (await leadRows(context, leadId)).find(match);
  if (!row) throw new WorkspaceError("NOT_FOUND", 404, "This booking link was not found, or its lead or property is with a colleague now.");
  return row;
}

/** Makes the link of a lead and property, or a new one that ends the old. */
export async function saveBookingLink(context: Context, rawLeadId: string, body: unknown) {
  if (context.membership.role === "MANAGER") throw new WorkspaceError("PERMISSION_DENIED", 403, "Managers can't book viewings. Ask the agent, an owner or an administrator.");
  const leadId = parseInput(idSchema, rawLeadId), input = parseInput(bookingLinkSchema, body), propertyId = canonicalUuid(input.propertyId);
  serverKey();
  await enforceRateLimit([{ rule: { scope: "calendar.link.member", limit: 60, windowSeconds: 3600 }, subject: context.membership.id }], "Too many links. Wait a while and try again.");
  const { requests: [existing] } = await asServer("ViewingLinkFor", dc => sdk.viewingLinkFor(dc, { organizationId: context.organizationId, leadId, propertyId }));
  const now = Date.now(), state = existing ? bookingState(existing, now) : null, expiresAt = Math.max(now + BOOKING_DAYS * DAY, state?.booked?.end ?? 0);
  await asServer("SaveViewingLink", dc => sdk.saveViewingLink(dc, {
    organizationId: context.organizationId, actorUid: context.request.user.uid, id: existing?.id ?? randomUUID(), version: (existing?.version ?? 0) + 1, leadId, propertyId,
    membershipId: input.assignedMembershipId, durationMinutes: input.durationMinutes, expiresAt: iso(expiresAt),
    restart: Boolean(state && !state.booked && state.step !== "WAITING" && state.step !== "OFFERED"),
  }));
  return view(await onlyOne(context, leadId, row => canonicalUuid(row.propertyId) === propertyId), context.organization.name);
}

/** The agent's answer to a request. Confirming books the viewing, or moves the one already booked through the same link. */
export async function answerBooking(context: Context, rawLeadId: string, rawId: string, body: unknown) {
  if (context.membership.role === "MANAGER") throw new WorkspaceError("PERMISSION_DENIED", 403, "Managers can't answer booking requests. Ask the agent, an owner or an administrator.");
  const leadId = parseInput(idSchema, rawLeadId), id = parseInput(idSchema, rawId), input = parseInput(bookingAnswerSchema, body);
  const row = await onlyOne(context, leadId, candidate => canonicalUuid(candidate.id) === id), who = { organizationId: context.organizationId, actorUid: context.request.user.uid }, now = Date.now();
  if (input.action === "decline") {
    await asServer("DeclineViewingRequest", dc => sdk.declineViewingRequest(dc, { ...who, id, leadId, expectedUpdatedAt: input.expectedUpdatedAt, note: input.note }));
  } else if (input.action === "offer") {
    const start = Date.parse(input.startsAt);
    if (start <= now || start > now + 365 * DAY) throw new WorkspaceError("VALIDATION_ERROR", 400, "Choose a future time within one year.");
    const taken = await busyTimes({ organizationId: context.organizationId, id, membershipId: row.membershipId, propertyId: row.propertyId, viewingId: row.viewing?.id ?? NONE }, start, start + row.durationMinutes * MINUTE);
    if (taken.busy.some(span => overlaps(span, { start, end: start + row.durationMinutes * MINUTE }))) throw new WorkspaceError("TIME_TAKEN", 409, "The agent or the property is taken at that time. Offer another one.");
    await asServer("OfferViewingTime", dc => sdk.offerViewingTime(dc, { ...who, id, leadId, expectedUpdatedAt: input.expectedUpdatedAt, startsAt: iso(start), heldUntil: iso(holdFor(now, start)), note: input.note }));
  } else {
    const agentUid = canonicalUuid(context.membership.id) === canonicalUuid(row.membershipId), startsAt = row.startsAt;
    if (row.status !== "REQUESTED" || !startsAt) throw changed();
    await confirm({
      ...who, row: { ...row, id, leadId, organizationId: context.organizationId }, startsAt, expectedUpdatedAt: input.expectedUpdatedAt, byClient: false, refuseClash: !input.acceptClash,
      // The agent is told only when someone else confirmed for them.
      notice: agentUid ? null : { title: "Viewing confirmed for you", body: `${row.lead.fullName} · ${spokenTime(Date.parse(startsAt))}`, leadId },
    });
  }
  return view(await onlyOne(context, leadId, candidate => canonicalUuid(candidate.id) === id), context.organization.name);
}

const changed = () => new WorkspaceError("CONFLICT", 409, "This request changed in the meantime. Reload to see where it stands.");

interface Confirmation {
  organizationId: string; actorUid: string; startsAt: string; expectedUpdatedAt: string; byClient: boolean; refuseClash: boolean;
  row: { id: string; leadId: string; organizationId: string; propertyId: string; membershipId: string; durationMinutes: number; expiresAt: string; clientNote?: string | null; viewing?: { scheduledAt: string; durationMinutes?: number | null; status: string } | null; viewingId?: string | null };
  notice: { title: string; body: string; leadId: string | null } | null;
}
async function confirm({ row, startsAt, notice, byClient, ...input }: Confirmation) {
  const viewing = row.viewing as ({ id?: string; status: string; scheduledAt: string } | null | undefined), booked = viewing?.status === "SCHEDULED" && Date.parse(viewing.scheduledAt) > Date.now();
  const bookedId = booked ? row.viewingId ?? viewing?.id : null, start = Date.parse(startsAt);
  await asServer("ConfirmViewingRequest", dc => sdk.confirmViewingRequest(dc, {
    organizationId: input.organizationId, actorUid: input.actorUid, id: row.id, leadId: row.leadId, propertyId: row.propertyId, membershipId: row.membershipId, expectedUpdatedAt: input.expectedUpdatedAt,
    fromStatus: byClient ? sdk.ViewingRequestStatus.OFFERED : sdk.ViewingRequestStatus.REQUESTED, startsAt, durationMinutes: row.durationMinutes, viewingId: bookedId ?? randomUUID(), book: !bookedId, move: Boolean(bookedId),
    // The client can still change or cancel until the viewing is over.
    expiresAt: iso(Math.max(Date.parse(row.expiresAt), start + row.durationMinutes * MINUTE)), notes: row.clientNote ? `From the client: ${row.clientNote}` : null, byClient,
    notify: Boolean(notice), noticeLeadId: notice?.leadId ?? null, title: notice?.title ?? "Viewing confirmed", body: (notice?.body ?? "Viewing confirmed").slice(0, 500), refuseClash: input.refuseClash,
  }));
}

const draftSchema = z.strictObject({ message: z.enum(["INVITE", "CONFIRMATION"]) });
/** Puts the prepared message in the lead's newest conversation as a draft reply. It is checked and approved there like any other. */
export async function draftBookingMessage(context: Context, rawLeadId: string, rawId: string, body: unknown) {
  const leadId = parseInput(idSchema, rawLeadId), id = parseInput(idSchema, rawId), input = parseInput(draftSchema, body);
  const booking = view(await onlyOne(context, leadId, row => canonicalUuid(row.id) === id), context.organization.name), content = input.message === "INVITE" ? booking.invite : booking.confirmation;
  if (!content) throw changed();
  const { conversations } = await listConversations(context, { leadId }), conversation = conversations.find(row => row.channel === "WHATSAPP") ?? conversations[0];
  if (!conversation) throw new WorkspaceError("NO_CONVERSATION", 409, "This lead has no conversation in the inbox yet. Copy the message instead.");
  await createReply(context, conversation.id, { content });
  return { conversationId: conversation.id };
}

// ---------------------------------------------------------------- free times

async function busyTimes(who: { organizationId: string; id: string; membershipId: string; propertyId: string; viewingId: string }, from: number, to: number) {
  const data = await asServer("BookingBusyTimes", dc => sdk.bookingBusyTimes(dc, { ...who, from: iso(from), to: iso(to), viewingsFrom: iso(from - 4 * HOUR), callsFrom: iso(from - 8 * HOUR) }));
  const lasting = (start: string, minutes: number): Span => ({ start: Date.parse(start), end: Date.parse(start) + minutes * MINUTE });
  const busy = [
    ...data.viewings.map(row => lasting(row.scheduledAt, viewingMinutes(row.durationMinutes))), ...data.videoCalls.map(row => lasting(row.startsAt, row.durationMinutes)), ...data.held.map(row => lasting(row.startsAt!, row.durationMinutes)),
    ...[...data.meetings, ...data.blocks].map(row => ({ start: Date.parse(row.startsAt), end: Date.parse(row.endsAt) })),
  ];
  return { busy, week: workingWeek(data.hours?.week) };
}

// ---------------------------------------------------------------- clients

const invalid = () => new WorkspaceError("NOT_FOUND", 404, "This booking link is not valid any more. Please ask for a new one.");

async function forKey(key: string) {
  const parsed = readBookingLinkKey(key), secret = vaultKey();
  if (!parsed || !secret) return null;
  const { requests: [row] } = await asServer("ViewingRequestForServer", dc => sdk.viewingRequestForServer(dc, { id: parsed.id }));
  if (!row || !bookingLinkValid(secret, parsed.id, row.version, parsed.signature)) return null;
  const { membership, lead, property } = row, holder = canonicalUuid(row.membershipId);
  // The same people who could book it by hand. When the lead or property went to a colleague, the page still shows a booked viewing but offers no times.
  const administers = membership.role === "OWNER" || membership.role === "ADMIN";
  const holdsBoth = [lead.assignedMembershipId, property.assignedMembershipId].every(id => id != null && canonicalUuid(id) === holder);
  const available = membership.status === "ACTIVE" && Boolean(membership.userProfileUid) && property.inventoryStatus === "AVAILABLE" && (administers || (membership.role === "AGENT" && holdsBoth));
  return { row, id: parsed.id, available, opensLead: administers || (lead.assignedMembershipId != null && canonicalUuid(lead.assignedMembershipId) === holder) };
}
type Found = NonNullable<Awaited<ReturnType<typeof forKey>>>;

async function timesFor({ row, id, available }: Found, now: number) {
  if (!available) return [];
  const { busy, week } = await busyTimes({ organizationId: row.organizationId, id, membershipId: row.membershipId, propertyId: row.propertyId, viewingId: row.viewingId ?? NONE }, now, now + (BOOKING_DAYS + 1) * DAY);
  return freeTimes({ now, week, busy, minutes: row.durationMinutes });
}

/** Whether to ask about WhatsApp reminders: only with a number on record, and not again for the same number. */
async function reminderContact({ row }: Found) {
  const { contactId, contact } = row.lead;
  if (!contactId || !contact?.normalizedPhone) return null;
  const { agreement } = await asServer("ViewingReminderAgreementFor", dc => sdk.viewingReminderAgreementFor(dc, { organizationId: row.organizationId, contactId }));
  return agreement && !agreement.withdrawnAt && agreement.normalizedPhone === contact.normalizedPhone ? null : { contactId, phone: contact.normalizedPhone };
}

/** The page itself is limited too, so nobody can try addresses quickly. */
export const limitBookingPage = (headers: Headers) =>
  enforceRateLimit([{ rule: { scope: "calendar.booking.page", limit: 120, windowSeconds: 60 }, subject: requestClientIp({ headers } as Request) ?? "" }], "Too many requests. Please wait a moment and try again.");

/** Everything the public page shows. No reference, unit, address or client name, and never why a time is missing. */
export async function publicBooking(key: string): Promise<PublicBooking | null> {
  const found = await forKey(key);
  if (!found) return null;
  const { row } = found, now = Date.now(), state = bookingState(row, now);
  const [times, reminder] = await Promise.all([state.step === "DONE" ? [] : timesFor(found, now), reminderContact(found)]);
  return {
    company: row.organization.name, agent: row.membership.userProfile?.displayName || "Your agent", ...publicProperty(row.property), minutes: row.durationMinutes, ...state, note: state.step === "OFFERED" || state.step === "DECLINED" ? row.agentNote ?? null : null,
    times, reminderText: reminder ? reminderWording(row.organization.name) : null,
  };
}

/** A client's step. The link is checked again, and the time is worked out again on the server, whatever the page showed. */
export async function clientAction(request: Request, key: string, body: unknown): Promise<{ done: true }> {
  await enforceRateLimit([
    { rule: { scope: "calendar.booking.ip", limit: 30, windowSeconds: 600 }, subject: requestClientIp(request) ?? "" },
    { rule: { scope: "calendar.booking.link", limit: 20, windowSeconds: 600 }, subject: readBookingLinkKey(key)?.id ?? "invalid" },
  ], "Too many changes. Please wait a few minutes and try again.");
  const input = parseInput(clientActionSchema, body), found = await forKey(key);
  if (!found) throw invalid();
  const { row, id, opensLead } = found, now = Date.now(), state = bookingState(row, now), uid = row.membership.userProfileUid;
  if (!uid || state.step === "DONE") throw changed();
  const who = opensLead ? row.lead.fullName : "A client", about = propertyLabel(row.property), noticeLeadId = opensLead ? row.leadId : null;
  const base = { organizationId: row.organizationId, id, version: row.version, expectedUpdatedAt: row.updatedAt, leadId: row.leadId, propertyId: row.propertyId, membershipId: row.membershipId, actorUid: uid, noticeLeadId };
  const text = (...parts: Array<string | null>) => parts.filter(Boolean).join(" · ").slice(0, 500);

  if (input.action === "request") {
    const start = Date.parse(input.startsAt);
    if (!(await timesFor(found, now)).includes(start)) throw new WorkspaceError("TIME_TAKEN", 409, "This time was just taken. Please choose another.");
    const reminder = input.reminders ? await reminderContact(found) : null;
    await asServer("RequestViewingTime", dc => sdk.requestViewingTime(dc, {
      ...base, startsAt: iso(start), durationMinutes: row.durationMinutes, heldUntil: iso(holdFor(now, start)), remindAt: iso(remindFor(now, start)), note: input.note,
      agreed: Boolean(reminder), contactId: reminder?.contactId ?? NONE, phone: reminder?.phone ?? "", wording: reminderWording(row.organization.name),
      title: state.booked ? "Client asks for another time" : "Client asks for a viewing", body: text(who, about, spokenTime(start)),
    }));
  } else if (input.action === "accept") {
    if (state.step !== "OFFERED" || state.time !== Date.parse(input.startsAt) || !found.available) throw changed();
    try {
      await confirm({
        organizationId: row.organizationId, actorUid: uid, row: { ...row, id }, startsAt: row.startsAt!, expectedUpdatedAt: row.updatedAt, byClient: true, refuseClash: true,
        notice: { title: "Client accepted your time", body: text(who, about, spokenTime(state.time)), leadId: noticeLeadId },
      });
    } catch (error) {
      // The words for members say what is in the way; a client only learns that the time is gone.
      if (error instanceof WorkspaceError && error.status < 500) throw new WorkspaceError("TIME_TAKEN", 409, "This time can't be booked any more. Please choose another.");
      throw error;
    }
  } else {
    const cancelViewing = input.action === "cancel";
    if (cancelViewing ? !state.booked : state.step !== "WAITING" && state.step !== "OFFERED") throw changed();
    const keepsViewing = !cancelViewing && Boolean(state.booked), time = cancelViewing ? state.booked!.start : state.time!;
    await asServer("CloseViewingRequestByClient", dc => sdk.closeViewingRequestByClient(dc, {
      ...base, status: keepsViewing ? sdk.ViewingRequestStatus.CONFIRMED : sdk.ViewingRequestStatus.CANCELLED, cancelViewing, viewingId: row.viewingId ?? NONE, step: cancelViewing ? "VIEWING_CANCELLED" : "WITHDRAWN",
      title: cancelViewing ? "Client cancelled a viewing" : keepsViewing ? "Client keeps the booked time" : "Client took back a request", body: text(who, about, spokenTime(time)),
    }));
  }
  return { done: true };
}

// ---------------------------------------------------------------- worker

/** Tells the agent and the administrators of requests nobody answered, from the every-minute tick. Each is marked with its notification, so it is sent once. */
export async function remindWaitingRequests() {
  const { requests } = await asServer("ViewingRequestsToRemind", dc => sdk.viewingRequestsToRemind(dc, { limit: BATCH }));
  let sent = 0, failed = 0;
  for (const row of requests) {
    const { membership, lead } = row, administers = membership.role === "OWNER" || membership.role === "ADMIN";
    if (!membership.userProfileUid || !row.startsAt) continue;
    const opensLead = administers || (lead.assignedMembershipId != null && canonicalUuid(lead.assignedMembershipId) === canonicalUuid(row.membershipId));
    try {
      await asServer("RemindViewingRequest", dc => sdk.remindViewingRequest(dc, {
        organizationId: row.organizationId, id: row.id, expectedUpdatedAt: row.updatedAt, membershipId: row.membershipId, actorUid: membership.userProfileUid!, leadId: row.leadId, noticeLeadId: opensLead ? row.leadId : null,
        title: "A viewing request is still waiting", body: [propertyLabel(row.property), spokenTime(Date.parse(row.startsAt!))].join(" · ").slice(0, 500),
      }));
      sent++;
    } catch (error) {
      if (error instanceof WorkspaceError && error.status === 409) continue; // answered or changed since it was read
      failed++;
    }
  }
  if (failed) console.error(JSON.stringify({ event: "calendar.request_reminders_unsent", count: failed }));
  return { sent, failed };
}
