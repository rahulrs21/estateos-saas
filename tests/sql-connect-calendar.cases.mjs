import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { before, describe, it } from "node:test";

/** Phase 10A (docs/CALENDAR_PLAN.md): the period query, moving viewings, clashes, working hours, busy time and reminders. */
export function registerCalendarCases({sdk, run, forbidden, dc}) {
  describe("Phase 10A calendar", {concurrency: false}, () => {
    const suffix = randomUUID(), uid = name => `calendar-${name}-${suffix}`;
    const owner = uid("owner"), admin = uid("admin"), manager = uid("manager"), agent = uid("agent"), agent2 = uid("agent2"), former = uid("former"), foreign = uid("foreign");
    const members = {[admin]: randomUUID(), [manager]: randomUUID(), [agent]: randomUUID(), [agent2]: randomUUID(), [former]: randomUUID()};
    const key = value => value.replaceAll("-", "").toLowerCase();
    const server = async (operation, variables) => (await operation(dc, variables)).data;
    const HOUR = 3_600_000, base = Math.ceil(Date.now() / HOUR) * HOUR + 10 * 24 * HOUR;
    /** A time `hours` after the start of an empty stretch ten days from now. Each test uses hours of its own. */
    const at = hours => new Date(base + hours * HOUR).toISOString();
    let org, orgB, property, property2, taken, lead, lead2;
    const refused = (work, message) => assert.rejects(work, error => new RegExp(message).test(String(error.message ?? error)));
    const book = (actor, hours, extra = {}) => run(sdk.scheduleLeadPropertyViewing, actor, {organizationId: org, leadId: lead, propertyId: property, scheduledAt: at(hours), assignedMembershipId: members[agent], ...extra});
    const viewingOf = async id => (await dc.executeGraphql("query V($org:UUID!,$id:UUID!){leadPropertyViewing(key:{organizationId:$org,id:$id}){id scheduledAt durationMinutes status customerConfirmation agentRemindedAt updatedAt assignedMembershipId}}", {variables: {org, id}})).data.leadPropertyViewing;
    const move = async (actorUid, id, hours, extra = {}) => server(sdk.moveLeadPropertyViewing, {organizationId: org, actorUid, leadId: lead, viewingId: id, expectedUpdatedAt: (await viewingOf(id)).updatedAt, scheduledAt: at(hours), durationMinutes: 60, ...extra});
    const cancel = async id => run(sdk.updateLeadPropertyViewing, owner, {organizationId: org, leadId: lead, viewingId: id, status: "CANCELLED", expectedUpdatedAt: (await viewingOf(id)).updatedAt, assignedMembershipId: members[agent], customerConfirmation: "PENDING"});
    const period = (actorUid, membershipIds, from = -48, to = 400, organizationId = org) => server(sdk.calendarPeriod, {organizationId, actorUid, membershipIds, from: at(from), to: at(to), viewingsFrom: at(from - 4), callsFrom: at(from - 8)});

    before(async () => {
      for (const person of [owner, admin, manager, agent, agent2, former, foreign]) await run(sdk.upsertMyProfile, person, {displayName: person.split("-")[1]});
      const a = await run(sdk.createOrganization, owner, {name: "Calendar A", slug: `calendar-a-${suffix}`}), b = await run(sdk.createOrganization, foreign, {name: "Calendar B", slug: `calendar-b-${suffix}`});
      org = a.organization.id; members[owner] = a.ownerMembership.id; orgB = b.organization.id; members[foreign] = b.ownerMembership.id;
      for (const [person, role, status] of [[admin, "ADMIN", "ACTIVE"], [manager, "MANAGER", "ACTIVE"], [agent, "AGENT", "ACTIVE"], [agent2, "AGENT", "ACTIVE"], [former, "AGENT", "SUSPENDED"]])
        await dc.executeGraphql(`mutation M($org:UUID!,$id:UUID!,$uid:String!,$email:String!){membership_insert(data:{organizationId:$org,id:$id,userProfileUid:$uid,email:$email,role:${role},status:${status}})}`, {variables: {org, id: members[person], uid: person, email: `${person}@example.test`.slice(0, 250)}});
      const createProperty = async (reference, assignedMembershipId, inventoryStatus = "AVAILABLE") => (await run(sdk.createProperty, owner, {organizationId: org, propertyReference: `${reference}-${suffix}`, propertyType: "APARTMENT", marketType: "SECONDARY", bedrooms: 1, emirate: "DUBAI", community: "Dubai Marina", areaUnit: "SQFT", occupancyStatus: "VACANT", inventoryStatus, assignedMembershipId})).property.id;
      property = await createProperty("CAL1", members[agent]); property2 = await createProperty("CAL2", members[agent2]); taken = await createProperty("CAL3", members[agent]);
      const createLead = async (fullName, assignedMembershipId) => (await run(sdk.createLead, owner, {organizationId: org, fullName, assignedMembershipId})).lead.id;
      lead = await createLead("Calendar Client", members[agent]); lead2 = await createLead("Second Client", members[agent2]);
      for (const propertyId of [property, property2, taken]) await run(sdk.saveLeadPropertyInterest, owner, {organizationId: org, leadId: lead, propertyId, status: "SAVED"});
      await run(sdk.saveLeadPropertyInterest, owner, {organizationId: org, leadId: lead2, propertyId: property, status: "SAVED"});
    });

    it("keeps booking as it was for the phone app, and stores a length when one is given", async () => {
      const plain = await viewingOf((await book(agent, 0)).viewing.id);
      assert.equal(plain.durationMinutes, null);
      const long = await viewingOf((await book(agent, 0, {durationMinutes: 90})).viewing.id);
      assert.equal(long.durationMinutes, 90, "without asking for the warning, two bookings at once are saved as before");
      for (const durationMinutes of [10, 241]) await forbidden(sdk.scheduleLeadPropertyViewing, agent, {organizationId: org, leadId: lead, propertyId: property, scheduledAt: at(1), assignedMembershipId: members[agent], durationMinutes});
      for (const row of [plain, long]) await cancel(row.id);
    });

    it("warns about the agent's other viewing, and only when the times really meet", async () => {
      const first = (await book(agent, 10, {durationMinutes: 90})).viewing.id;
      await run(sdk.scheduleLeadPropertyViewing, owner, {organizationId: org, leadId: lead, propertyId: property2, scheduledAt: at(9), assignedMembershipId: members[owner], durationMinutes: 60, refuseClash: true});
      await refused(book(agent, 11, {refuseClash: true}), "VIEWING_CLASH_BOTH"); // 11:00 is inside 10:00 to 11:30, for the agent and the property
      await refused(book(agent, 9.5, {refuseClash: true, propertyId: taken}), "VIEWING_CLASH_AGENT");
      await refused(run(sdk.scheduleLeadPropertyViewing, owner, {organizationId: org, leadId: lead2, propertyId: property, scheduledAt: at(10), assignedMembershipId: members[owner], refuseClash: true}), "VIEWING_CLASH_PROPERTY");
      const after = (await book(agent, 11.5, {refuseClash: true})).viewing.id, before = (await book(agent, 9, {refuseClash: true, durationMinutes: 60})).viewing.id;
      const anyway = (await book(agent, 10.5)).viewing.id;
      for (const id of [first, after, before, anyway]) await cancel(id);
      await cancel((await book(agent, 10, {refuseClash: true})).viewing.id); // a cancelled viewing takes no time
    });

    it("counts a viewing without a length as an hour", async () => {
      const plain = (await book(agent, 20)).viewing.id;
      await refused(book(agent, 20.75, {refuseClash: true}), "VIEWING_CLASH_BOTH");
      const next = (await book(agent, 21, {refuseClash: true})).viewing.id;
      for (const id of [plain, next]) await cancel(id);
    });

    it("warns about the agent's meetings, video calls and busy time, their own or as a guest", async () => {
      const add = (source, variables) => dc.executeGraphql(source, {variables: {org, ...variables}});
      const meeting = randomUUID(), call = randomUUID();
      await add(`mutation A($org:UUID!,$id:UUID!,$by:UUID!,$guest:UUID!,$uid:String!,$from:Timestamp!,$to:Timestamp!) @transaction {communicationMeeting_insert(data:{organizationId:$org,id:$id,organizerMembershipId:$by,title:"Quarterly secret",provider:IN_PERSON,startsAt:$from,endsAt:$to,createdByUid:$uid}) communicationMeetingAttendee_insert(data:{organizationId:$org,meetingId:$id,membershipId:$guest})}`, {id: meeting, by: members[owner], guest: members[agent], uid: owner, from: at(30), to: at(32)});
      await refused(book(agent, 31.5, {refuseClash: true}), "VIEWING_CLASH_AGENT");
      await cancel((await book(agent, 32, {refuseClash: true})).viewing.id);
      await add(`mutation A($org:UUID!,$id:UUID!,$by:UUID!,$guest:UUID!,$uid:String!,$from:Timestamp!) @transaction {videoCall_insert(data:{organizationId:$org,id:$id,kind:TEAM,hostMembershipId:$by,title:"Private team call",status:SCHEDULED,scheduled:true,startsAt:$from,durationMinutes:300,createdByUid:$uid}) videoCallInvitee_insert(data:{organizationId:$org,callId:$id,membershipId:$guest,status:INVITED})}`, {id: call, by: members[owner], guest: members[agent], uid: owner, from: at(40)});
      await refused(book(agent, 44.5, {refuseClash: true}), "VIEWING_CLASH_AGENT"); // the call lasts five hours
      await cancel((await book(agent, 45, {refuseClash: true})).viewing.id);
      await add("mutation D($org:UUID!,$id:UUID!){videoCallInvitee_updateMany(where:{organizationId:{eq:$org},callId:{eq:$id}},data:{status:DECLINED})}", {id: call});
      await cancel((await book(agent, 41, {refuseClash: true})).viewing.id);
      const {block} = await server(sdk.addCalendarBlock, {organizationId: org, actorUid: agent, title: "Dentist", startsAt: at(50), endsAt: at(52)});
      await refused(book(owner, 51, {refuseClash: true}), "VIEWING_CLASH_AGENT");
      await server(sdk.removeCalendarBlock, {organizationId: org, actorUid: agent, id: block.id});
      await cancel((await book(owner, 51, {refuseClash: true})).viewing.id);
    });

    it("moves a viewing with its history, and asks the client again only for a new time", async () => {
      const id = (await book(agent, 60, {customerConfirmation: "CONFIRMED"})).viewing.id;
      await move(agent, id, 60, {durationMinutes: 120});
      const longer = await viewingOf(id);
      assert.equal(longer.durationMinutes, 120); assert.equal(longer.customerConfirmation, "CONFIRMED", "only the length changed");
      const events = async () => (await dc.executeGraphql("query E($org:UUID!,$id:UUID!){automationEvents(where:{organizationId:{eq:$org},targetId:{eq:$id}}){triggerType}}", {variables: {org, id}})).data.automationEvents.length;
      const started = await events();
      await move(agent, id, 61, {durationMinutes: 45});
      const moved = await viewingOf(id);
      assert.equal(Date.parse(moved.scheduledAt), Date.parse(at(61))); assert.equal(moved.durationMinutes, 45); assert.equal(moved.customerConfirmation, "PENDING");
      assert.equal(await events(), started, "a move is not a new viewing for workflows");
      const {activities} = (await dc.executeGraphql("query A($org:UUID!,$lead:UUID!){activities(where:{organizationId:{eq:$org},leadId:{eq:$lead},kind:{eq:LEAD_PROPERTY_VIEWING_UPDATED}},orderBy:[{createdAt:DESC}],limit:1){actorUid metadata}}", {variables: {org, lead}})).data;
      assert.equal(activities[0].actorUid, agent); assert.equal(Date.parse(activities[0].metadata.previousScheduledAt), Date.parse(at(60))); assert.equal(Date.parse(activities[0].metadata.scheduledAt), Date.parse(at(61)));
      await cancel(id);
    });

    it("moves a viewing over its own old time without a warning, but not onto another", async () => {
      const id = (await book(agent, 70)).viewing.id, other = (await book(agent, 73)).viewing.id;
      await move(agent, id, 70.5);
      await refused(move(agent, id, 72.5), "VIEWING_CLASH_BOTH");
      await move(agent, id, 72.5, {refuseClash: false});
      await cancel(id); await cancel(other);
    });

    it("lets only owners, administrators and the agent with both records move a viewing", async () => {
      const id = (await book(agent, 80)).viewing.id;
      await refused(move(manager, id, 81), "INVENTORY_ACCESS_REQUIRED");
      await refused(move(agent2, id, 81), "PROPERTY_UNAVAILABLE_OR_FORBIDDEN");
      await refused(move(former, id, 81), "INVENTORY_ACCESS_REQUIRED");
      await refused(move(foreign, id, 81), "INVENTORY_ACCESS_REQUIRED");
      await refused(server(sdk.moveLeadPropertyViewing, {organizationId: orgB, actorUid: foreign, leadId: lead, viewingId: id, expectedUpdatedAt: (await viewingOf(id)).updatedAt, scheduledAt: at(81), durationMinutes: 60}), "PROPERTY_UNAVAILABLE_OR_FORBIDDEN");
      await forbidden(sdk.moveLeadPropertyViewing, owner, {organizationId: org, actorUid: owner, leadId: lead, viewingId: id, expectedUpdatedAt: (await viewingOf(id)).updatedAt, scheduledAt: at(81), durationMinutes: 60}); // no browser can call it
      const stale = (await viewingOf(id)).updatedAt;
      await move(admin, id, 81);
      await refused(server(sdk.moveLeadPropertyViewing, {organizationId: org, actorUid: admin, leadId: lead, viewingId: id, expectedUpdatedAt: stale, scheduledAt: at(82), durationMinutes: 60}), "VIEWING_CHANGED_RELOAD");
      await refused(move(admin, id, -24 * 30), "INVENTORY_ACCESS_REQUIRED"); // in the past
      assert.equal(Date.parse((await viewingOf(id)).scheduledAt), Date.parse(at(81)), "nothing refused was saved");
      await cancel(id);
      await refused(move(admin, id, 83), "VIEWING_CHANGED_RELOAD"); // a cancelled viewing stays cancelled
    });

    it("does not move a viewing of a property that is no longer available", async () => {
      const id = (await book(agent, 90, {propertyId: taken})).viewing.id;
      const status = value => dc.executeGraphql(`mutation S($org:UUID!,$id:UUID!){property_update(key:{organizationId:$org,id:$id},data:{inventoryStatus:${value}})}`, {variables: {org, id: taken}});
      await status("RESERVED");
      await refused(move(owner, id, 91), "PROPERTY_UNAVAILABLE_OR_FORBIDDEN");
      await status("AVAILABLE"); await cancel(id);
    });

    it("shows the period's appointments of the chosen people, and never reads the title of a colleague's busy time", async () => {
      const id = (await book(agent, 100)).viewing.id;
      await server(sdk.addCalendarBlock, {organizationId: org, actorUid: agent, title: "Hospital visit", startsAt: at(101), endsAt: at(102)});
      const mine = await period(agent, [members[agent]]);
      assert.equal(mine.viewings.length, 1); assert.equal(key(mine.viewings[0].id), key(id)); assert.equal(mine.viewings[0].lead.fullName, "Calendar Client");
      assert.equal(mine.meetings.length, 1, "a meeting they were invited to is theirs too");
      assert.equal(mine.videoCalls.length, 0, "a declined call is not");
      assert.equal(mine.ownBlocks[0].title, "Hospital visit"); assert.equal(mine.busyBlocks.length, 0);
      const seen = await period(owner, [members[agent]]);
      assert.equal(seen.busyBlocks.length, 1); assert.doesNotMatch(JSON.stringify(seen), /Hospital/); assert.equal(seen.ownBlocks.length, 0);
      assert.equal((await period(owner, [members[agent2]])).viewings.length, 0);
      assert.equal((await period(agent, [members[agent]], 100.5, 200)).viewings.length, 1, "one already under way is still shown");
      assert.equal((await period(agent, [members[agent]], 300, 400)).viewings.length, 0);
      assert.ok(mine.members.some(row => key(row.id) === key(members[agent2]))); assert.ok(!mine.members.some(row => key(row.id) === key(members[former])));
      await refused(period(former, [members[agent]]), "ACTIVE_MEMBERSHIP_REQUIRED");
      await refused(period(foreign, [members[agent]]), "ACTIVE_MEMBERSHIP_REQUIRED");
      const other = await period(foreign, [members[agent]], -48, 400, orgB);
      assert.deepEqual([other.viewings, other.meetings, other.videoCalls, other.busyBlocks, other.ownBlocks, other.hours].map(rows => rows.length), [0, 0, 0, 0, 0, 0], "another company's people are never found");
      await forbidden(sdk.calendarPeriod, owner, {organizationId: org, actorUid: owner, membershipIds: [members[agent]], from: at(0), to: at(1), viewingsFrom: at(0), callsFrom: at(0)});
      await cancel(id);
    });

    it("reads notes with a viewing, and answers a time check only to those who may book it", async () => {
      const id = (await book(agent, 105, {notes: "Ask for the key"})).viewing.id, none = "00000000-0000-4000-8000-000000000000";
      assert.equal((await period(owner, [members[agent]])).viewings.find(row => key(row.id) === key(id)).viewingNotes, "Ask for the key");
      const access = async (actorUid, organizationId = org) => { const found = await server(sdk.viewingTimeAccess, {organizationId, actorUid, leadId: lead, propertyId: property, viewingId: id}); return [found.lead, found.property, found.viewing].map(Boolean); };
      for (const person of [owner, admin, agent]) assert.deepEqual(await access(person), [true, true, true]);
      for (const person of [manager, agent2, former, foreign]) assert.deepEqual(await access(person), [false, false, false], person.split("-")[1]);
      assert.deepEqual(await access(foreign, orgB), [false, false, false]);
      const nothing = await server(sdk.viewingTimeAccess, {organizationId: org, actorUid: owner, leadId: lead, propertyId: none, viewingId: none});
      assert.deepEqual([nothing.property, nothing.viewing], [null, null]);
      await forbidden(sdk.viewingTimeAccess, owner, {organizationId: org, actorUid: owner, leadId: lead, propertyId: property, viewingId: id});
      await cancel(id);
    });

    it("lists only the person's own follow-ups and tasks", async () => {
      await run(sdk.scheduleLeadFollowUp, agent, {organizationId: org, leadId: lead, followUpAt: at(110), followUpNote: "Call about parking"});
      assert.equal((await period(agent, [members[agent]])).followUps.length, 1);
      assert.equal((await period(owner, [members[agent]])).followUps.length, 0);
    });

    it("keeps working hours and busy time to the person themselves", async () => {
      const week = Array.from({length: 7}, (_, day) => day > 4 ? null : {start: "10:00", end: "19:00"});
      for (const actorUid of [agent, agent]) await server(sdk.saveWorkingHours, {organizationId: org, actorUid, week});
      const {hours} = await period(owner, [members[agent], members[agent2]]);
      assert.equal(hours.length, 1); assert.deepEqual(hours[0].week, week); assert.equal(key(hours[0].membershipId), key(members[agent]));
      await refused(server(sdk.saveWorkingHours, {organizationId: org, actorUid: foreign, week}), "ACTIVE_MEMBERSHIP_REQUIRED");
      await refused(server(sdk.addCalendarBlock, {organizationId: org, actorUid: former, startsAt: at(1), endsAt: at(2)}), "ACTIVE_MEMBERSHIP_REQUIRED");
      const {block} = await server(sdk.addCalendarBlock, {organizationId: org, actorUid: agent, startsAt: at(120), endsAt: at(121)});
      for (const actorUid of [owner, agent2, foreign]) await refused(server(sdk.removeCalendarBlock, {organizationId: org, actorUid, id: block.id}), "CALENDAR_BLOCK_NOT_FOUND");
      await server(sdk.removeCalendarBlock, {organizationId: org, actorUid: agent, id: block.id});
      await forbidden(sdk.addCalendarBlock, agent, {organizationId: org, actorUid: agent, startsAt: at(1), endsAt: at(2)});
    });

    it("reminds the agent once, and again after a move", async () => {
      const id = (await book(agent, 130)).viewing.id;
      const due = async (from, to) => (await server(sdk.viewingsToRemind, {from: at(from), to: at(to), limit: 50})).viewings.filter(row => key(row.organizationId) === key(org));
      assert.equal((await due(127, 128)).length, 0);
      const [row] = await due(129, 130);
      assert.equal(key(row.id), key(id)); assert.equal(row.assignedMembership.userProfileUid, agent);
      const remind = scheduledAt => server(sdk.remindViewingAgent, {organizationId: org, viewingId: id, scheduledAt, membershipId: members[agent], actorUid: agent, leadId: lead, title: "Viewing at 3:00 PM", body: "CAL1"});
      await refused(remind(at(131)), "VIEWING_CHANGED_RELOAD");
      await remind(row.scheduledAt);
      await refused(remind(row.scheduledAt), "VIEWING_CHANGED_RELOAD");
      const notices = async person => (await run(sdk.listInAppNotifications, person, {organizationId: org, limit: 50})).notifications.filter(item => item.type === "VIEWING");
      assert.equal((await notices(agent)).length, 1); assert.equal((await notices(owner)).length, 0);
      assert.equal((await due(129, 130)).length, 0);
      await move(agent, id, 130, {durationMinutes: 30});
      assert.equal((await due(129, 130)).length, 0, "a new length alone is no reason for a second reminder");
      await move(agent, id, 129.5);
      assert.equal((await due(129, 130)).length, 1);
      await cancel(id);
      assert.equal((await due(129, 130)).length, 0);
      await forbidden(sdk.viewingsToRemind, owner, {from: at(0), to: at(1), limit: 5});
    });
  });
}
