import "server-only";

import { requireActiveOrganizationRequest } from "@/modules/organizations/server/context";
import { canonicalUuid } from "@/modules/organizations/server/identifiers";
import { addDays, dayKey, dayStart, HOUR, readCalendarQuery, viewDays, workingWeek } from "../model";
import { visibleEntries } from "../redact";
import type { CalendarData, CalendarTask } from "../types";
import { waitingBookings } from "./booking";
import { asServer, isAdministrator, sdk } from "./data";

/** Rows of one kind a page can hold. A month of six full diaries stays far below it. */
const LIMIT = 1000;

/** The calendar page. Colleagues' details are taken out here, before anything is sent to the browser. */
export async function getCalendarData(query: Record<string, string | string[] | undefined>): Promise<CalendarData> {
  const context = await requireActiveOrganizationRequest(), me = canonicalUuid(context.membership.id), today = dayKey(Date.now());
  const asked = readCalendarQuery(query, today), days = viewDays(asked.view, asked.date), chosen = asked.people.map(canonicalUuid);
  const from = dayStart(days[0]!), to = dayStart(addDays(days.at(-1)!, 1)), iso = (time: number) => new Date(time).toISOString();
  const [data, requests] = await Promise.all([asServer("CalendarPeriod", dc => sdk.calendarPeriod(dc, {
    organizationId: context.organizationId, actorUid: context.request.user.uid, membershipIds: [...new Set([me, ...chosen])],
    from: iso(from), to: iso(to), viewingsFrom: iso(from - 4 * HOUR), callsFrom: iso(from - 8 * HOUR), limit: LIMIT,
  })), waitingBookings(context)]);
  const members = data.members.map(row => { const id = canonicalUuid(row.id); return { id, name: row.userProfile?.displayName || row.email, you: id === me }; }).sort((a, b) => Number(b.you) - Number(a.you) || a.name.localeCompare(b.name));
  // Someone who left, or an ID from another company, is simply not there.
  const wanted = members.filter(member => chosen.includes(member.id)), people = wanted.length ? wanted : members.filter(member => member.you);
  const week = (id: string) => workingWeek(data.hours.find(row => canonicalUuid(row.membershipId) === id)?.week);
  const inPeriod = (entry: { start: number; end: number }) => entry.start < to && entry.end > from;
  const tasks: CalendarTask[] = [
    ...data.followUps.map(row => ({ id: canonicalUuid(row.id), title: row.title, due: row.dueAt, detail: row.lead.fullName, href: `/leads/${canonicalUuid(row.leadId)}` })),
    ...data.workTasks.map(row => ({ id: canonicalUuid(row.id), title: row.title, due: row.dueAt, detail: null,
      href: row.dealId ? `/deals/${canonicalUuid(row.dealId)}` : row.leadId ? `/leads/${canonicalUuid(row.leadId)}` : "/workspace/tasks" })),
  ].sort((a, b) => Date.parse(a.due) - Date.parse(b.due));
  return {
    organizationId: canonicalUuid(context.organizationId), view: asked.view, date: asked.date, today, me, canBook: context.membership.role !== "MANAGER", administers: isAdministrator(context),
    members, people, hours: Object.fromEntries(people.map(person => [person.id, week(person.id)])), myHours: week(me),
    entries: visibleEntries({ membershipId: me, uid: context.request.user.uid, role: context.membership.role }, people.map(person => person.id), data).filter(inPeriod),
    requests,
    // They are the person's own, so they are shown with their own calendar only.
    tasks: people.some(person => person.you) ? tasks : [],
    full: [data.viewings, data.meetings, data.videoCalls, data.ownBlocks, data.busyBlocks].some(rows => rows.length >= LIMIT),
  };
}
