import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { describe, it } from "node:test";
import { fixture as f } from "./fixtures/sql-connect-fixtures.mjs";

/**
 * Browsers that ring for video calls (docs/VIDEO_CALLS.md#push) against the SQL Connect emulator: a member registers
 * only their own browser in a company they belong to, registering again moves the one row, only its owner removes it,
 * and tokens are read by the server only. Company A: owner-a, agent-a. Company B: owner-b.
 */
export function registerWebPushCases({sdk, run, forbidden, dc}) {
  describe("Web push devices", {concurrency: false}, () => {
    const key = value => String(value).replaceAll("-", "").toLowerCase();
    const server = async (operation, variables) => (await operation(dc, variables)).data;
    const rows = async id => (await dc.executeGraphql("query D($id: UUID!) { webPushDevices(where: {id: {eq: $id}}) { organizationId membershipId } }", {variables: {id}})).data.webPushDevices;
    const id = randomUUID(), token = `fcm-${id}-token-value`;
    const register = (uid, organizationId, extra = {}) => run(sdk.registerWebPushDevice, uid, {organizationId, id, token, ...extra});
    const devices = async (organizationId, ...membershipIds) => (await server(sdk.webPushDevicesForMembers, {organizationId, membershipIds})).webPushDevices;

    it("registers the member's own browser, and the server finds it for that member only", async () => {
      await register("agent-a", f.orgA);
      const [row, ...more] = await rows(id);
      assert.equal(more.length, 0);
      assert.equal(key(row.membershipId), key(f.memberAgentA), "the membership comes from the signed-in identity");
      assert.deepEqual((await devices(f.orgA, f.memberAgentA)).map(device => device.token), [token]);
      assert.equal((await devices(f.orgA, f.memberOwnerA)).length, 0);
      assert.equal((await devices(f.orgB, f.memberAgentA)).length, 0, "never across companies");
    });

    it("refuses another company, signed-out callers and malformed tokens", async () => {
      await forbidden(sdk.registerWebPushDevice, "owner-b", {organizationId: f.orgA, id: randomUUID(), token: "fcm-token-for-the-wrong-company"});
      await forbidden(sdk.registerWebPushDevice, null, {organizationId: f.orgA, id: randomUUID(), token: "fcm-token-signed-out-caller"});
      await forbidden(sdk.registerWebPushDevice, "agent-a", {organizationId: f.orgA, id: randomUUID(), token: "short"});
    });

    it("moves the one row when someone else signs in on the same browser", async () => {
      await register("owner-b", f.orgB);
      const found = await rows(id);
      assert.equal(found.length, 1);
      assert.equal(key(found[0].organizationId), key(f.orgB));
      assert.equal((await devices(f.orgA, f.memberAgentA)).length, 0, "the previous person is no longer called there");
    });

    it("lets only its own member remove it", async () => {
      await run(sdk.unregisterWebPushDevice, "owner-a", {organizationId: f.orgB, id}).catch(() => null);
      assert.equal((await rows(id)).length, 1);
      await run(sdk.unregisterWebPushDevice, "owner-b", {organizationId: f.orgB, id});
      assert.equal((await rows(id)).length, 0);
    });

    it("keeps reading and clearing tokens server-only", async () => {
      await forbidden(sdk.webPushDevicesForMembers, "owner-a", {organizationId: f.orgA, membershipIds: [f.memberAgentA]});
      await forbidden(sdk.removeWebPushDevices, "owner-a", {organizationId: f.orgA, ids: [id]});
      await forbidden(sdk.removeWebPushDevicesOfUser, "owner-a", {uid: "agent-a"});
    });

    it("signing out forgets all of that person's browsers and nobody else's", async () => {
      const second = randomUUID(), other = randomUUID();
      await register("agent-a", f.orgA);
      await register("agent-a", f.orgA, {id: second, token: `fcm-${second}-token-value`});
      await register("owner-a", f.orgA, {id: other, token: `fcm-${other}-token-value`});
      await server(sdk.removeWebPushDevicesOfUser, {uid: "agent-a"});
      assert.equal((await devices(f.orgA, f.memberAgentA)).length, 0);
      assert.equal((await rows(other)).length, 1);
      await server(sdk.removeWebPushDevices, {organizationId: f.orgA, ids: [other]});
      assert.equal((await rows(other)).length, 0);
    });
  });
}
