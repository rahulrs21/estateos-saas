import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { describe, it } from "node:test";
import { fixture as f } from "./fixtures/sql-connect-fixtures.mjs";

/**
 * Mobile push devices and delivery (docs/MOBILE_APP.md#push) against the SQL Connect emulator:
 * a member registers only their own phone in a company they belong to, registering again moves the
 * one row, only its owner removes it, and the push worker's operations are server-only.
 * Company A: owner-a, agent-a. Company B: owner-b. Fictional identities only.
 */
export function registerMobileCases({sdk, run, forbidden, dc}) {
  describe("Mobile push devices", {concurrency: false}, () => {
    const key = value => String(value).replaceAll("-", "").toLowerCase();
    const server = async (operation, variables) => (await operation(dc, variables)).data;
    const device = async id => (await dc.executeGraphql("query D($id: UUID!) { mobileDevices(where: {id: {eq: $id}}) { organizationId membershipId platform appVersion } }", {variables: {id}})).data.mobileDevices;
    const id = randomUUID();
    const register = (uid, organizationId, extra = {}) => run(sdk.registerMobileDevice, uid, {organizationId, id, token: `fcm-${id}-token-value`, platform: sdk.MobilePlatform.ANDROID, appVersion: "0.1.0", ...extra});

    it("registers the member's own phone in a company they belong to", async () => {
      await register("agent-a", f.orgA);
      const rows = await device(id);
      assert.equal(rows.length, 1);
      assert.equal(key(rows[0].organizationId), key(f.orgA));
      assert.equal(key(rows[0].membershipId), key(f.memberAgentA), "the membership comes from the signed-in identity, never the request");
    });

    it("refuses companies the member does not belong to, signed-out callers and malformed values", async () => {
      await forbidden(sdk.registerMobileDevice, "owner-b", {organizationId: f.orgA, id: randomUUID(), token: "fcm-token-for-the-wrong-company", platform: sdk.MobilePlatform.ANDROID, appVersion: "0.1.0"});
      await forbidden(sdk.registerMobileDevice, null, {organizationId: f.orgA, id: randomUUID(), token: "fcm-token-signed-out-caller", platform: sdk.MobilePlatform.ANDROID, appVersion: "0.1.0"});
      await forbidden(sdk.registerMobileDevice, "agent-a", {organizationId: f.orgA, id: randomUUID(), token: "short", platform: sdk.MobilePlatform.ANDROID, appVersion: "0.1.0"});
    });

    it("moves the one row when the phone is registered again elsewhere (another company or member)", async () => {
      await register("owner-b", f.orgB, {platform: sdk.MobilePlatform.IOS, appVersion: "0.2.0"});
      const rows = await device(id);
      assert.equal(rows.length, 1, "a phone is never registered twice");
      assert.equal(key(rows[0].organizationId), key(f.orgB));
      assert.equal(rows[0].appVersion, "0.2.0");
    });

    it("lets only the registration's own member remove it", async () => {
      await run(sdk.unregisterMobileDevice, "owner-a", {organizationId: f.orgB, id}).catch(() => null);
      assert.equal((await device(id)).length, 1, "someone else cannot remove it");
      await run(sdk.unregisterMobileDevice, "owner-b", {organizationId: f.orgB, id});
      assert.equal((await device(id)).length, 0);
    });

    it("keeps the push worker's operations server-only", async () => {
      const since = "2020-01-01T00:00:00Z";
      await forbidden(sdk.pendingPushNotifications, "owner-a", {since, limit: 10});
      await forbidden(sdk.pushDevices, "owner-a", {organizationId: f.orgA, membershipId: f.memberAgentA, admins: false});
      await forbidden(sdk.markNotificationsPushed, "owner-a", {organizationId: f.orgA, ids: [randomUUID()]});
      await forbidden(sdk.removeMobileDevices, "owner-a", {organizationId: f.orgA, ids: [randomUUID()]});
    });

    it("queues new notifications until they are marked as pushed, and finds the recipient's phones", async () => {
      await register("agent-a", f.orgA);
      // Only from here on: suites before this one can leave more than one page (100) waiting within a minute.
      const since = new Date(Date.now() - 1_000).toISOString();
      const notificationId = randomUUID();
      await dc.executeGraphql(`mutation N($org: UUID!, $id: UUID!, $member: UUID!) { inAppNotification_insert(data: {organizationId: $org, id: $id, audience: MEMBER, recipientMembershipId: $member, type: LEAD_ASSIGNED, title: "New lead assigned", body: "Fictional lead", actorUid: "owner-a"}) }`,
        {variables: {org: f.orgA, id: notificationId, member: f.memberAgentA}});
      const queued = (await server(sdk.pendingPushNotifications, {since, limit: 1000})).notifications.map(row => key(row.id));
      assert.ok(queued.includes(key(notificationId)));
      const phones = await server(sdk.pushDevices, {organizationId: f.orgA, membershipId: f.memberAgentA, admins: false});
      assert.deepEqual(phones.member.map(row => key(row.id)), [key(id)]);
      await server(sdk.markNotificationsPushed, {organizationId: f.orgA, ids: [notificationId]});
      const after = (await server(sdk.pendingPushNotifications, {since, limit: 1000})).notifications.map(row => key(row.id));
      assert.ok(!after.includes(key(notificationId)), "a notification is pushed at most once");
      await server(sdk.removeMobileDevices, {organizationId: f.orgA, ids: [id]});
      assert.equal((await device(id)).length, 0);
    });
  });
}
