import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { before, describe, it } from "node:test";
import { fixture as f } from "./fixtures/sql-connect-fixtures.mjs";

/**
 * Video calls against the SQL Connect emulator with the real stored operations
 * (docs/VIDEO_CALLS.md#access). Team calls belong to the host and the people
 * invited, not even to the owner. Client calls are also open to the lead's agent
 * and to owners and administrators. Guest and webhook operations are server only.
 * Company A: owner-a, admin-a, manager-a, agent-a. Company B: owner-b.
 */
export function registerVideoCallCases({sdk, run, forbidden, dc}) {
  describe("Video calls", {concurrency: false}, () => {
    const key = value => String(value).replaceAll("-", "").toLowerCase();
    const server = async (operation, variables) => (await operation(dc, variables)).data;
    const org = {organizationId: f.orgA}, later = minutes => new Date(Date.now() + minutes * 60_000).toISOString();
    const input = (extra = {}) => ({...org, id: randomUUID(), kind: "TEAM", title: "Weekly review", hasLead: false, leadId: null, hasContact: false, contactId: null, scheduled: false, status: "LIVE",
      startsAt: new Date().toISOString(), startedAt: new Date().toISOString(), durationMinutes: 30, agenda: null, waitingRoom: true, recordStart: false, ...extra});
    const planned = {scheduled: true, status: "SCHEDULED", startsAt: later(60), startedAt: null};
    const create = async (uid, extra) => { const variables = input(extra); await run(sdk.createVideoCall, uid, variables); return variables.id; };
    const get = async (uid, id) => (await run(sdk.getVideoCall, uid, {...org, id})).call;
    const invite = (uid, callId, membershipId, extra = {}) => run(sdk.inviteToVideoCall, uid, {...org, callId, membershipId, ringUntil: null, notificationId: randomUUID(), notificationTitle: "Video call", notificationBody: "Join", ...extra});
    const lists = async uid => { const data = await run(sdk.listVideoCalls, uid, {...org, staleBefore: later(-240), limit: 21, offset: 0}); return [...data.live, ...data.upcoming, ...data.past].map(row => key(row.id)); };
    const guest = async (callId, status = "WAITING") => { const id = randomUUID(); await server(sdk.createVideoCallGuest, {...org, callId, id, displayName: "Layla", status}); return id; };
    let leadId, team, client;

    before(async () => {
      leadId = randomUUID();
      await dc.executeGraphql(`mutation ($org: UUID!, $id: UUID!, $agent: UUID!) { lead_insert(data: {organizationId: $org, id: $id, fullName: "Video Lead", email: "video-lead@example.test", status: NEW, assignedMembershipId: $agent, createdByUid: "owner-a", updatedByUid: "owner-a"}) }`, {variables: {org: f.orgA, id: leadId, agent: f.memberAgentA}});
      team = await create("manager-a");
      client = await create("agent-a", {kind: "CLIENT", title: "Villa tour", hasLead: true, leadId, recordStart: true});
    });

    it("keeps a team call to its host and the people invited, even from the owner", async () => {
      assert.equal(key((await get("manager-a", team)).id), key(team));
      for (const uid of ["owner-a", "admin-a", "agent-a"]) { assert.equal(await get(uid, team), null, uid); assert.ok(!(await lists(uid)).includes(key(team)), uid); }
      await forbidden(sdk.joinVideoCall, "agent-a", {...org, id: team});
      await forbidden(sdk.inviteToVideoCall, "agent-a", {...org, callId: team, membershipId: f.memberAgentA, ringUntil: null, notificationId: randomUUID(), notificationTitle: "x", notificationBody: "x"});
      await invite("manager-a", team, f.memberAgentA, {ringUntil: later(1)});
      assert.ok((await lists("agent-a")).includes(key(team)));
      const {ringing} = await run(sdk.listRingingVideoCalls, "agent-a", org);
      assert.ok(ringing.some(row => key(row.call.id) === key(team)));
      await run(sdk.joinVideoCall, "agent-a", {...org, id: team});
      assert.equal((await get("agent-a", team)).invitees[0].status, "JOINED");
      assert.equal((await run(sdk.listRingingVideoCalls, "agent-a", org)).ringing.length, 0, "it stops ringing once answered");
    });

    it("opens a client call to the lead's agent, owners and administrators, but not to other colleagues", async () => {
      for (const uid of ["agent-a", "owner-a", "admin-a"]) assert.ok(await get(uid, client), uid);
      assert.equal(await get("manager-a", client), null);
      const rows = await run(sdk.listSubjectVideoCalls, "owner-a", {...org, leadId});
      assert.deepEqual(rows.calls.map(row => key(row.id)), [key(client)]);
      const {lead} = (await dc.executeGraphql(`query ($org: UUID!, $id: UUID!) { lead(key: {organizationId: $org, id: $id}) {firstResponseAt firstResponseKind} }`, {variables: {org: f.orgA, id: leadId}})).data;
      assert.ok(lead.firstResponseAt); assert.equal(lead.firstResponseKind, "MEETING");
    });

    it("refuses another company, signed-out people and unverified or non-password sign-ins everywhere", async () => {
      const operations = [
        [sdk.listVideoCalls, {staleBefore: later(-1), limit: 5, offset: 0}], [sdk.getVideoCall, {id: client}], [sdk.listRingingVideoCalls, {}], [sdk.listSubjectVideoCalls, {leadId}], [sdk.createVideoCall, input()], [sdk.joinVideoCall, {id: client}],
        [sdk.inviteToVideoCall, {callId: client, membershipId: f.memberAdminA, ringUntil: null, notificationId: randomUUID(), notificationTitle: "x", notificationBody: "x"}], [sdk.declineVideoCall, {callId: client}],
        [sdk.startVideoCall, {id: client, hasLead: true, leadId}], [sdk.updateVideoCall, {id: client, expectedRevision: 1, title: "x", startsAt: later(5), durationMinutes: 30, agenda: null, waitingRoom: true}],
        [sdk.saveVideoCallNotes, {id: client, notes: "x"}], [sdk.setVideoCallGuestLink, {id: client, guestAccess: true, waitingRoom: false, replaceBy: 0}], [sdk.decideVideoCallGuest, {callId: client, guestId: randomUUID(), status: "ADMITTED"}],
        [sdk.removeVideoCallGuest, {callId: client, guestId: randomUUID()}], [sdk.endVideoCall, {id: client, hasLead: true, leadId, minutes: 1}], [sdk.cancelVideoCall, {id: client}],
      ];
      for (const [operation, variables] of operations) {
        await forbidden(operation, "owner-b", {...org, ...variables});
        await forbidden(operation, null, {...org, ...variables});
        await forbidden(operation, "agent-a", {...org, ...variables}, {email_verified: false});
        await forbidden(operation, "agent-a", {...org, ...variables}, {firebase: {sign_in_provider: "anonymous"}});
      }
    });

    it("never lets a signed-in person use the guest and webhook operations", async () => {
      const operations = [
        [sdk.videoCallForServer, {id: client}], [sdk.videoCallGuestForServer, {callId: client, guestId: randomUUID()}], [sdk.createVideoCallGuest, {callId: client, id: randomUUID(), displayName: "X", status: "ADMITTED"}], [sdk.touchVideoCallGuest, {guestId: randomUUID()}],
        [sdk.setVideoCallGuestPresence, {guestId: randomUUID(), leftAt: later(0)}], [sdk.setVideoCallMemberLeft, {callId: client, membershipId: f.memberAgentA}], [sdk.reopenVideoCall, {id: client}], [sdk.finishVideoCall, {id: client, actorUid: "owner-a", hasLead: true, leadId, minutes: 1}],
      ];
      for (const [operation, variables] of operations) await forbidden(operation, "owner-a", operation === sdk.videoCallForServer ? variables : {...org, ...variables});
    });

    it("links calls only to records the person may see, and only as a client call", async () => {
      const lead = {kind: "CLIENT", hasLead: true, recordStart: true};
      await assert.rejects(create("manager-a", {...lead, leadId}), "a lead assigned to someone else");
      await assert.rejects(create("owner-a", {...lead, leadId: f.leadB}), "another company's lead");
      await assert.rejects(create("owner-a", {...lead, leadId: randomUUID()}), "a lead that does not exist");
      await assert.rejects(create("owner-a", {kind: "TEAM", hasLead: true, leadId, recordStart: true}), "a team call about a lead");
      await assert.rejects(create("owner-a", {kind: "CLIENT", hasContact: true, contactId: randomUUID()}), "a contact that does not exist");
      await assert.rejects(create("owner-a", {status: "SCHEDULED"}), "a status that does not match");
      await assert.rejects(invite("agent-a", client, f.memberSuspendedA), "a suspended colleague");
      await assert.rejects(invite("agent-a", client, randomUUID()), "a person from nowhere");
    });

    it("lets staff in the call answer guests, and only the host or an administrator remove them", async () => {
      const waiting = await guest(client), refused = await guest(client);
      await invite("agent-a", client, f.memberManagerA);
      const decide = (uid, guestId, status) => run(sdk.decideVideoCallGuest, uid, {...org, callId: client, guestId, status});
      await decide("manager-a", waiting, "ADMITTED");
      await decide("owner-a", refused, "DENIED");
      await assert.rejects(decide("owner-a", refused, "ADMITTED"), "a decision is final");
      await assert.rejects(decide("owner-a", await guest(client), "REMOVED"));
      await assert.rejects(run(sdk.decideVideoCallGuest, "manager-a", {...org, callId: team, guestId: await guest(client), status: "ADMITTED"}), "a guest of another call");
      await forbidden(sdk.removeVideoCallGuest, "manager-a", {...org, callId: client, guestId: waiting});
      await run(sdk.removeVideoCallGuest, "agent-a", {...org, callId: client, guestId: waiting});
      assert.equal((await server(sdk.videoCallGuestForServer, {...org, callId: client, guestId: waiting})).guest.status, "REMOVED");
      await assert.rejects(guest(team), "a team call has no guests until its host allows them");
    });

    it("lets only the host, or an administrator on a client call, change, end or add notes", async () => {
      const id = await create("agent-a", {kind: "CLIENT", ...planned}), internal = await create("manager-a", planned);
      await invite("agent-a", id, f.memberManagerA);
      const edit = (uid, callId, expectedRevision) => run(sdk.updateVideoCall, uid, {...org, id: callId, expectedRevision, title: "Moved", startsAt: later(120), durationMinutes: 45, agenda: null, waitingRoom: true});
      await assert.rejects(edit("manager-a", id, 1), "an invited colleague");
      await assert.rejects(edit("owner-a", internal, 1), "the owner on a team call they are not in");
      await edit("owner-a", id, 1);
      await assert.rejects(edit("agent-a", id, 1), "a stale edit never overwrites a newer one");
      const link = (uid, replaceBy) => run(sdk.setVideoCallGuestLink, uid, {...org, id, guestAccess: true, waitingRoom: true, replaceBy});
      await forbidden(sdk.setVideoCallGuestLink, "manager-a", {...org, id, guestAccess: false, waitingRoom: true, replaceBy: 0});
      await link("agent-a", 1);
      assert.equal((await get("agent-a", id)).guestLinkVersion, 2);
      await assert.rejects(link("agent-a", 5), "the version only moves one step");
      await forbidden(sdk.endVideoCall, "manager-a", {...org, id: client, hasLead: true, leadId, minutes: 3});
      await forbidden(sdk.saveVideoCallNotes, "manager-a", {...org, id: client, notes: "x"});
      await assert.rejects(run(sdk.endVideoCall, "agent-a", {...org, id: client, hasLead: false, leadId: null, minutes: 3}), "the lead's timeline cannot be skipped");
      await run(sdk.cancelVideoCall, "agent-a", {...org, id});
      await assert.rejects(run(sdk.startVideoCall, "agent-a", {...org, id, hasLead: false, leadId: null}), "a cancelled call cannot start");
      await assert.rejects(guest(id), "nor take guests");
    });

    it("starts, reopens and ends a call once, with the lead's timeline in step", async () => {
      const id = await create("agent-a", {kind: "CLIENT", hasLead: true, leadId, ...planned});
      await run(sdk.startVideoCall, "agent-a", {...org, id, hasLead: true, leadId});
      await assert.rejects(run(sdk.startVideoCall, "agent-a", {...org, id, hasLead: true, leadId}));
      await server(sdk.reopenVideoCall, {...org, id});
      const again = await get("agent-a", id);
      assert.deepEqual([again.status, again.startedAt ?? null], ["SCHEDULED", null]);
      await run(sdk.startVideoCall, "agent-a", {...org, id, hasLead: true, leadId});
      await run(sdk.endVideoCall, "agent-a", {...org, id, hasLead: true, leadId, minutes: 12});
      await assert.rejects(server(sdk.finishVideoCall, {...org, id, actorUid: "agent-a", hasLead: true, leadId, minutes: 12}), "a late webhook does not end it twice");
      await run(sdk.saveVideoCallNotes, "agent-a", {...org, id, notes: "Wants a sea view"});
      assert.equal((await get("owner-a", id)).notes, "Wants a sea view");
      const {activities, audit} = (await dc.executeGraphql(`query ($org: UUID!, $id: UUID!) { activities(where: {organizationId: {eq: $org}, targetId: {eq: $id}}) {kind} audit: auditLogs(where: {organizationId: {eq: $org}, targetId: {eq: $id}}) {action} }`, {variables: {org: f.orgA, id}})).data;
      assert.equal(activities.filter(row => row.kind === "VIDEO_CALL_ENDED").length, 1);
      for (const action of ["VIDEO_CALL_CREATED", "VIDEO_CALL_ENDED", "VIDEO_CALL_UPDATED"]) assert.ok(audit.some(row => row.action === action), action);
    });
  });
}
