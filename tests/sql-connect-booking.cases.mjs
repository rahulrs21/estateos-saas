import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { before, describe, it } from "node:test";

/** Phase 10B (docs/CALENDAR_PLAN.md): booking links, requests, answers, holds, agreements and reminders. */
export function registerBookingCases({sdk, run, forbidden, dc}) {
  describe("Phase 10B booking links", {concurrency: false}, () => {
    const suffix = randomUUID(), uid = name => `booking-${name}-${suffix}`;
    const owner = uid("owner"), manager = uid("manager"), agent = uid("agent"), agent2 = uid("agent2"), former = uid("former"), foreign = uid("foreign");
    const members = {[manager]: randomUUID(), [agent]: randomUUID(), [agent2]: randomUUID(), [former]: randomUUID()};
    const key = value => value.replaceAll("-", "").toLowerCase(), server = async (operation, variables) => (await operation(dc, variables)).data;
    const HOUR = 3_600_000, NONE = "00000000-0000-4000-8000-000000000000", base = Math.ceil(Date.now() / HOUR) * HOUR + 5 * 24 * HOUR;
    /** Each test uses hours of its own, five days from now and later. */
    const at = hours => new Date(base + hours * HOUR).toISOString();
    let org, orgB, property, property2, lead, lead2, contact;
    const refused = (work, message) => assert.rejects(work, error => new RegExp(message).test(String(error.message ?? error)));
    const query = async (source, variables) => (await dc.executeGraphql(source, {variables: {org, ...variables}})).data;
    const row = async id => (await query("query R($org:UUID!,$id:UUID!){viewingRequest(key:{organizationId:$org,id:$id}){id version status startsAt heldUntil remindedAt clientNote agentNote viewingId membershipId expiresAt updatedAt viewing{scheduledAt status customerConfirmation assignedMembershipId durationMinutes viewingNotes}}}", {id})).viewingRequest;
    const save = (actorUid, id, version, extra = {}) => server(sdk.saveViewingLink, {organizationId: org, actorUid, id, version, leadId: lead, propertyId: property, membershipId: members[agent], durationMinutes: 60, expiresAt: at(240), restart: false, ...extra});
    const facts = async (id, extra = {}) => { const {version, updatedAt} = await row(id); return {organizationId: org, id, version, expectedUpdatedAt: updatedAt, leadId: lead, propertyId: property, membershipId: members[agent], actorUid: agent, title: "Client asks", body: "BKG", ...extra}; };
    const ask = async (id, hours, extra = {}) => server(sdk.requestViewingTime, {...await facts(id), startsAt: at(hours), durationMinutes: 60, heldUntil: at(hours), remindAt: at(hours - 2), agreed: false, contactId: NONE, phone: "", wording: "", ...extra});
    const confirm = async (actorUid, id, extra = {}) => {
      const current = await row(id);
      return server(sdk.confirmViewingRequest, {...await facts(id), version: undefined, actorUid, fromStatus: "REQUESTED", startsAt: current.startsAt, durationMinutes: 60, viewingId: randomUUID(), book: true, move: false, expiresAt: current.expiresAt, byClient: false, notify: false, ...extra});
    };
    const close = async (id, extra = {}) => server(sdk.closeViewingRequestByClient, {...await facts(id), status: "CANCELLED", cancelViewing: false, viewingId: NONE, step: "WITHDRAWN", ...extra});
    const drop = async id => { const {viewingId} = await row(id); await close(id, viewingId ? {cancelViewing: true, viewingId, step: "VIEWING_CANCELLED"} : {}); };
    const history = async () => (await query("query H($org:UUID!,$lead:UUID!){activities(where:{organizationId:{eq:$org},leadId:{eq:$lead}},orderBy:[{createdAt:DESC}],limit:3){kind actorUid metadata}}", {lead})).activities;
    const link = randomUUID(), link2 = randomUUID();

    before(async () => {
      for (const person of [owner, manager, agent, agent2, former, foreign]) await run(sdk.upsertMyProfile, person, {displayName: person.split("-")[1]});
      const a = await run(sdk.createOrganization, owner, {name: "Booking A", slug: `booking-a-${suffix}`}), b = await run(sdk.createOrganization, foreign, {name: "Booking B", slug: `booking-b-${suffix}`});
      org = a.organization.id; members[owner] = a.ownerMembership.id; orgB = b.organization.id; members[foreign] = b.ownerMembership.id;
      for (const [person, role, status] of [[manager, "MANAGER", "ACTIVE"], [agent, "AGENT", "ACTIVE"], [agent2, "AGENT", "ACTIVE"], [former, "AGENT", "SUSPENDED"]])
        await query(`mutation M($org:UUID!,$id:UUID!,$uid:String!,$email:String!){membership_insert(data:{organizationId:$org,id:$id,userProfileUid:$uid,email:$email,role:${role},status:${status}})}`, {id: members[person], uid: person, email: `${person}@example.test`.slice(0, 250)});
      const createProperty = async reference => (await run(sdk.createProperty, owner, {organizationId: org, propertyReference: `${reference}-${suffix}`, propertyType: "APARTMENT", marketType: "SECONDARY", bedrooms: 1, emirate: "DUBAI", community: "Dubai Marina", areaUnit: "SQFT", occupancyStatus: "VACANT", inventoryStatus: "AVAILABLE", assignedMembershipId: members[agent]})).property.id;
      property = await createProperty("BKG1"); property2 = await createProperty("BKG2");
      const createLead = async fullName => (await run(sdk.createLead, owner, {organizationId: org, fullName, assignedMembershipId: members[agent]})).lead.id;
      lead = await createLead("Booking Client"); lead2 = await createLead("Other Client");
      for (const [leadId, propertyId] of [[lead, property], [lead2, property2]]) await run(sdk.saveLeadPropertyInterest, owner, {organizationId: org, leadId, propertyId, status: "SAVED"});
      contact = randomUUID();
      await query('mutation C($org:UUID!,$id:UUID!,$uid:String!){contact_insert(data:{organizationId:$org,id:$id,fullName:"Booking Client",phone:"+971500000001",normalizedPhone:"+971500000001",createdByUid:$uid})}', {id: contact, uid: owner});
    });

    it("lets only owners, administrators and the agent with both records make a link", async () => {
      for (const [person, message] of [[manager, "INVENTORY_ACCESS_REQUIRED"], [agent2, "PROPERTY_UNAVAILABLE_OR_FORBIDDEN"], [former, "INVENTORY_ACCESS_REQUIRED"], [foreign, "INVENTORY_ACCESS_REQUIRED"]]) await refused(save(person, link, 1), message);
      await refused(save(owner, link, 1, {membershipId: members[agent2]}), "VIEWING_ASSIGNEE_FORBIDDEN");
      await refused(save(agent, link, 1, {membershipId: members[owner]}), "VIEWING_ASSIGNEE_FORBIDDEN");
      await refused(save(agent, link, 1, {propertyId: property2}), "SHORTLIST_REQUIRED");
      await refused(server(sdk.saveViewingLink, {organizationId: orgB, actorUid: foreign, id: link, version: 1, leadId: lead, propertyId: property, membershipId: members[foreign], durationMinutes: 60, expiresAt: at(1), restart: false}), "PROPERTY_UNAVAILABLE_OR_FORBIDDEN");
      await save(agent, link, 1);
      await refused(save(agent, randomUUID(), 1), "VIEWING_REQUEST_CHANGED"); // one link for each lead and property
      await refused(save(agent, link, 3), "VIEWING_REQUEST_CHANGED");
      await save(owner, link, 2);
      assert.equal((await row(link)).version, 2);
      await save(agent, link2, 1, {leadId: lead2, propertyId: property2});
    });

    it("shows links to the agent and administrators only", async () => {
      const list = async (actorUid, organizationId = org) => (await server(sdk.leadViewingRequests, {organizationId, actorUid, leadId: lead})).requests.length;
      assert.deepEqual([await list(owner), await list(agent), await list(agent2), await list(manager), await list(former), await list(foreign), await list(foreign, orgB)], [1, 1, 0, 0, 0, 0, 0]);
      for (const operation of [sdk.leadViewingRequests, sdk.viewingLinkFor]) await forbidden(operation, owner, {organizationId: org, actorUid: owner, leadId: lead, propertyId: property});
      await forbidden(sdk.viewingRequestForServer, owner, {id: link});
    });

    it("stores a client's request, and nothing for a replaced or expired link", async () => {
      await refused(ask(link, 10, {version: 1}), "VIEWING_REQUEST_CHANGED");
      await refused(ask(link, 10, {organizationId: orgB}), "VIEWING_REQUEST_CHANGED");
      await refused(ask(link, -24 * 9), "VIEWING_REQUEST_CHANGED");
      await ask(link, 10, {note: "Is there parking?", noticeLeadId: lead});
      const asked = await row(link);
      assert.equal(asked.status, "REQUESTED"); assert.equal(asked.clientNote, "Is there parking?"); assert.equal(asked.viewingId, null, "nothing is booked");
      const [entry] = await history();
      assert.equal(entry.kind, "LEAD_VIEWING_REQUEST_CHANGED"); assert.equal(entry.metadata.step, "REQUESTED");
      const notices = async person => (await run(sdk.listInAppNotifications, person, {organizationId: org, limit: 50})).notifications.filter(item => item.type === "VIEWING").length;
      assert.deepEqual([await notices(agent), await notices(owner)], [1, 0]);
      const waiting = async actorUid => (await server(sdk.waitingViewingRequests, {organizationId: org, actorUid})).requests.length;
      assert.deepEqual([await waiting(agent), await waiting(owner), await waiting(agent2), await waiting(manager), await waiting(foreign)], [1, 1, 0, 0, 0]);
      const expire = value => query("mutation X($org:UUID!,$id:UUID!,$at:Timestamp!){viewingRequest_update(key:{organizationId:$org,id:$id},data:{expiresAt:$at})}", {id: link, at: value});
      await expire(at(-24 * 6));
      assert.equal((await server(sdk.viewingRequestForServer, {id: link})).requests.length, 0);
      await refused(ask(link, 11), "VIEWING_REQUEST_CHANGED");
      await expire(at(240));
      assert.equal((await server(sdk.viewingRequestForServer, {id: link})).requests.length, 1);
    });

    it("offers a held time to nobody else, and hands out times only", async () => {
      await refused(ask(link2, 10.5, {leadId: lead2, propertyId: property2}), "VIEWING_TIME_TAKEN");
      const busy = await server(sdk.bookingBusyTimes, {organizationId: org, membershipId: members[agent], propertyId: property2, id: link2, viewingId: NONE, from: at(0), to: at(48), viewingsFrom: at(-4), callsFrom: at(-8)});
      assert.equal(busy.held.length, 1); assert.equal(Date.parse(busy.held[0].startsAt), Date.parse(at(10)));
      assert.doesNotMatch(JSON.stringify(busy), /Booking|title|lead|property/i);
      const own = await server(sdk.bookingBusyTimes, {organizationId: org, membershipId: members[agent], propertyId: property, id: link, viewingId: NONE, from: at(0), to: at(48), viewingsFrom: at(-4), callsFrom: at(-8)});
      assert.equal(own.held.length, 0, "the client's own request does not block them");
      await ask(link2, 11, {leadId: lead2, propertyId: property2});
      await close(link2, {leadId: lead2, propertyId: property2});
      await close(link);
      await ask(link2, 10, {leadId: lead2, propertyId: property2}); // free again
      await close(link2, {leadId: lead2, propertyId: property2});
      const both = await Promise.allSettled([ask(link, 14), ask(link2, 14, {leadId: lead2, propertyId: property2})]);
      assert.equal(both.filter(result => result.status === "fulfilled").length, 1, "two clients at the same moment: one gets the time");
      for (const [id, extra] of [[link, {}], [link2, {leadId: lead2, propertyId: property2}]]) if ((await row(id)).status === "REQUESTED") await close(id, extra);
    });

    it("confirms once, as a booked viewing with its history and workflow event", async () => {
      await ask(link, 20);
      for (const [person, message] of [[manager, "INVENTORY_ACCESS_REQUIRED"], [agent2, "PROPERTY_UNAVAILABLE_OR_FORBIDDEN"], [former, "INVENTORY_ACCESS_REQUIRED"], [foreign, "INVENTORY_ACCESS_REQUIRED"]]) await refused(confirm(person, link), message);
      await refused(confirm(agent, link, {startsAt: at(21)}), "VIEWING_REQUEST_CHANGED");
      await refused(confirm(agent, link, {byClient: true}), "VIEWING_REQUEST_CHANGED"); // a client cannot confirm their own request
      const result = await Promise.allSettled([confirm(agent, link), confirm(owner, link)]);
      assert.equal(result.filter(entry => entry.status === "fulfilled").length, 1, "two people at the same moment book it once");
      const booked = await row(link);
      assert.equal(booked.status, "CONFIRMED"); assert.equal(booked.viewing.customerConfirmation, "CONFIRMED"); assert.equal(key(booked.viewing.assignedMembershipId), key(members[agent])); assert.equal(Date.parse(booked.viewing.scheduledAt), Date.parse(at(20)));
      const {automationEvents, leadPropertyViewings} = await query('query E($org:UUID!,$id:UUID!,$lead:UUID!){automationEvents(where:{organizationId:{eq:$org},targetId:{eq:$id},triggerType:{eq:"viewing.scheduled"}}){id} leadPropertyViewings(where:{organizationId:{eq:$org},leadId:{eq:$lead}}){id}}', {id: booked.viewingId, lead});
      assert.equal(automationEvents.length, 1); assert.equal(leadPropertyViewings.length, 1);
      assert.equal((await history())[0].metadata.byClient, false);
      await drop(link);
      const dropped = await row(link);
      assert.equal(dropped.viewing.status, "CANCELLED"); assert.equal(dropped.viewing.customerConfirmation, "DECLINED");
      await refused(close(link, {cancelViewing: true, viewingId: dropped.viewingId}), "VIEWING_REQUEST_CHANGED");
    });

    it("books two clients of one agent for the same time only after a warning", async () => {
      const other = {leadId: lead2, propertyId: property2};
      await ask(link, 30);
      await query("mutation X($org:UUID!,$id:UUID!){viewingRequest_update(key:{organizationId:$org,id:$id},data:{heldUntil:null})}", {id: link}); // the day passed
      await ask(link2, 30.5, other);
      const result = await Promise.allSettled([confirm(owner, link), confirm(agent, link2, other)]);
      assert.equal(result.filter(entry => entry.status === "fulfilled").length, 1);
      assert.match(String(result.find(entry => entry.status === "rejected").reason.message), /VIEWING_CLASH_AGENT/);
      const [left, extra] = (await row(link)).status === "REQUESTED" ? [link, {}] : [link2, other];
      await confirm(agent, left, {...extra, refuseClash: false});
      await drop(link);
      await close(link2, {...other, cancelViewing: true, viewingId: (await row(link2)).viewingId});
    });

    it("moves the booked viewing when a change is confirmed, and keeps it until then", async () => {
      await ask(link, 40); await confirm(agent, link);
      const first = await row(link);
      await ask(link, 41, {note: "Later please"});
      assert.equal(Date.parse((await row(link)).viewing.scheduledAt), Date.parse(at(40)));
      await confirm(agent, link, {viewingId: first.viewingId, book: false, move: true});
      const moved = await row(link);
      assert.equal(moved.viewingId, first.viewingId); assert.equal(Date.parse(moved.viewing.scheduledAt), Date.parse(at(41))); assert.equal(moved.viewing.customerConfirmation, "CONFIRMED");
      const [entry] = await history();
      assert.equal(entry.kind, "LEAD_PROPERTY_VIEWING_UPDATED"); assert.equal(Date.parse(entry.metadata.previousScheduledAt), Date.parse(at(40)));
      await ask(link, 42);
      await refused(confirm(agent, link, {viewingId: randomUUID(), book: false, move: true}), "VIEWING_REQUEST_CHANGED");
      await close(link, {status: "CONFIRMED"});
      assert.equal((await row(link)).viewing.status, "SCHEDULED", "taking back a change keeps the viewing");
      await drop(link);
    });

    it("books an offered time when the client accepts it, and nothing else", async () => {
      await ask(link, 50);
      const offer = async (actorUid, extra = {}) => server(sdk.offerViewingTime, {organizationId: org, actorUid, id: link, leadId: lead, expectedUpdatedAt: (await row(link)).updatedAt, startsAt: at(52), heldUntil: at(52), note: "Keys are there at noon", ...extra});
      for (const [person, message] of [[manager, "INVENTORY_ACCESS_REQUIRED"], [agent2, "LEAD_NOT_FOUND_OR_FORBIDDEN"], [foreign, "INVENTORY_ACCESS_REQUIRED"]]) await refused(offer(person), message);
      await refused(offer(agent, {startsAt: at(-24 * 9)}), "VIEWING_REQUEST_CHANGED");
      await offer(agent);
      assert.equal((await row(link)).agentNote, "Keys are there at noon");
      await refused(confirm(agent, link, {fromStatus: "OFFERED"}), "VIEWING_REQUEST_CHANGED"); // the agent cannot accept for the client
      await confirm(agent, link, {fromStatus: "OFFERED", byClient: true, notify: true});
      const booked = await row(link);
      assert.equal(booked.status, "CONFIRMED"); assert.equal(booked.agentNote, null); assert.equal((await history())[0].metadata.byClient, true);
      await drop(link);
    });

    it("declines, and starts again with a new link", async () => {
      await ask(link, 60);
      const decline = async (actorUid, extra = {}) => server(sdk.declineViewingRequest, {organizationId: org, actorUid, id: link, leadId: lead, expectedUpdatedAt: (await row(link)).updatedAt, note: "The tenant is away", ...extra});
      await refused(decline(agent2), "LEAD_NOT_FOUND_OR_FORBIDDEN"); await refused(decline(agent, {expectedUpdatedAt: at(0)}), "VIEWING_REQUEST_CHANGED");
      await decline(agent);
      assert.equal((await row(link)).status, "DECLINED"); assert.equal((await row(link)).heldUntil, null);
      await refused(decline(agent), "VIEWING_REQUEST_CHANGED");
      const {version} = await row(link);
      await save(agent, link, version + 1, {restart: true});
      const fresh = await row(link);
      assert.deepEqual([fresh.status, fresh.agentNote, fresh.viewingId, fresh.startsAt], ["OPEN", null, null, null]);
    });

    it("keeps an agreement with its words and number, apart from marketing", async () => {
      await ask(link, 70, {agreed: true, contactId: contact, phone: "+971500000001", wording: "Booking A may send me WhatsApp reminders about my viewings."});
      const read = async organizationId => (await server(sdk.viewingReminderAgreementFor, {organizationId, contactId: contact})).agreement;
      assert.equal((await read(org)).normalizedPhone, "+971500000001"); assert.equal(await read(orgB), null);
      const {viewingReminderAgreement: agreement, contact: person} = await query("query A($org:UUID!,$id:UUID!){viewingReminderAgreement(key:{organizationId:$org,contactId:$id}){wording source agreedAt} contact(key:{organizationId:$org,id:$id}){marketingConsent}}", {id: contact}).catch(() => query("query A($org:UUID!,$id:UUID!){viewingReminderAgreement(key:{organizationId:$org,contactId:$id}){wording source agreedAt}}", {id: contact}));
      assert.match(agreement.wording, /WhatsApp reminders/); assert.equal(agreement.source, "BOOKING_LINK"); assert.ok(agreement.agreedAt);
      if (person) assert.notEqual(person.marketingConsent, "AGREED");
      await close(link);
    });

    it("reminds the agent and administrators once of an unanswered request", async () => {
      await ask(link, 80, {remindAt: new Date(Date.now() - 1000).toISOString()});
      const due = async () => (await server(sdk.viewingRequestsToRemind, {limit: 50})).requests.filter(item => key(item.id) === key(link));
      const [item] = await due();
      const remind = () => server(sdk.remindViewingRequest, {organizationId: org, id: link, expectedUpdatedAt: item.updatedAt, membershipId: members[agent], actorUid: agent, leadId: lead, noticeLeadId: lead, title: "Still waiting", body: "BKG1"});
      await remind(); await refused(remind(), "VIEWING_REQUEST_CHANGED");
      const notices = async person => (await run(sdk.listInAppNotifications, person, {organizationId: org, limit: 50})).notifications.filter(entry => entry.title === "Still waiting").length;
      assert.deepEqual([await notices(agent), await notices(owner), await notices(agent2)], [1, 1, 0]);
      assert.equal((await due()).length, 0);
      await confirm(agent, link); await drop(link);
    });

    it("gives the link to the next agent after a handover, and nothing to the former one", async () => {
      await ask(link, 90);
      await run(sdk.assignLead, owner, {organizationId: org, leadId: lead, assignedMembershipId: members[agent2]}).catch(() => query("mutation L($org:UUID!,$id:UUID!,$to:UUID!){lead_update(key:{organizationId:$org,id:$id},data:{assignedMembershipId:$to})}", {id: lead, to: members[agent2]}));
      await query("mutation P($org:UUID!,$id:UUID!,$to:UUID!){property_update(key:{organizationId:$org,id:$id},data:{assignedMembershipId:$to})}", {id: property, to: members[agent2]});
      await refused(confirm(agent, link), "PROPERTY_UNAVAILABLE_OR_FORBIDDEN");
      assert.equal((await server(sdk.leadViewingRequests, {organizationId: org, actorUid: agent, leadId: lead})).requests.length, 0);
      const {requests: [found]} = await server(sdk.viewingLinkFor, {organizationId: org, leadId: lead, propertyId: property});
      await save(agent2, link, found.version + 1, {membershipId: members[agent2]});
      assert.equal((await row(link)).status, "REQUESTED", "the client's request is not lost");
      await confirm(agent2, link, {membershipId: members[agent2]});
      assert.equal(key((await row(link)).viewing.assignedMembershipId), key(members[agent2]));
    });
  });
}
