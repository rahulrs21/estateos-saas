import "server-only";

import { getMessaging } from "firebase-admin/messaging";
import { getFirebaseAdminApp } from "@/lib/firebase/admin";
import { enforceRateLimit } from "@/lib/rate-limit/server";
import { asMember, asServer, sdk, type Context } from "@/modules/communications/server/data";
import { parseInput } from "@/modules/communications/server/validation";
import { WorkspaceError } from "@/modules/organizations/server/errors";
import { canonicalUuid } from "@/modules/organizations/server/identifiers";
import type { RungPhone } from "@/modules/mobile/push-delivery";
import { ringMobileDevices } from "@/modules/mobile/server/push";
import { callMessage, deliver, deviceId, deviceSchema, testMessage, type PushDevice, type PushMessage, type RingingPush } from "../model";

/*
 * Browsers that ring for video calls (docs/VIDEO_CALLS.md#push). Registering runs as the signed-in member; tokens are
 * read only here. A push is a hint: when it fails the call still rings in open tabs, so nothing here stops a call.
 */

const SEND_LIMIT_MS = 5_000;
/** The local emulators have no messaging service, and tests must never reach the real one. */
const emulated = () => Boolean(process.env.FIREBASE_AUTH_EMULATOR_HOST);

export async function registerDevice(context: Context, body: unknown) {
  const {token} = parseInput(deviceSchema, body);
  await enforceRateLimit([{rule: {scope: "push.register.member", limit: 60, windowSeconds: 600}, subject: context.membership.id}], "Too many requests. Wait a moment and try again.");
  await asMember(context, "RegisterWebPushDevice", (dc, options) => sdk.registerWebPushDevice(dc, {organizationId: context.organizationId, id: deviceId(token), token}, options));
  return {registered: true};
}

export async function unregisterDevice(context: Context, body: unknown) {
  const {token} = parseInput(deviceSchema, body);
  await asMember(context, "UnregisterWebPushDevice", (dc, options) => sdk.unregisterWebPushDevice(dc, {organizationId: context.organizationId, id: deviceId(token)}, options));
  return {registered: false};
}

async function devicesOf(organizationId: string, membershipIds: string[]): Promise<PushDevice[]> {
  const {webPushDevices} = await asServer("WebPushDevicesForMembers", dc => sdk.webPushDevicesForMembers(dc, {organizationId, membershipIds}));
  return webPushDevices.map(row => ({id: canonicalUuid(row.id), token: row.token}));
}

function send(organizationId: string, devices: PushDevice[], message: PushMessage) {
  return deliver(devices, message, {
    send: async (tokens, content) => (await getMessaging(getFirebaseAdminApp()).sendEachForMulticast({tokens, ...content})).responses.map(item => item.success ? null : item.error?.code ?? "unknown"),
    remove: async ids => { await asServer("RemoveWebPushDevices", dc => sdk.removeWebPushDevices(dc, {organizationId, ids})); },
  });
}

/** Sends a test to the caller's own browser, so they can see that it works. */
export async function testDevice(context: Context, body: unknown) {
  const {token} = parseInput(deviceSchema, body);
  await enforceRateLimit([{rule: {scope: "push.test.member", limit: 5, windowSeconds: 60}, subject: context.membership.id}], "Wait a minute before sending another test.");
  const mine = (await devicesOf(context.organizationId, [context.membership.id])).filter(device => device.id === deviceId(token));
  if (!mine.length) throw new WorkspaceError("NOT_FOUND", 404, "Call alerts are off on this device. Turn them on again.");
  if (emulated()) throw new WorkspaceError("CONFLICT", 409, "Push notifications are not available in local development.");
  const {sent, failed} = await send(context.organizationId, mine, testMessage());
  if (!sent) {
    console.warn(JSON.stringify({event: "push.test_failed", codes: failed}));
    throw new WorkspaceError("CONFLICT", 409, "The test could not be sent. Turn call alerts off and on again, then try once more.");
  }
  return {sent: true};
}

/** Rings the invited colleagues' browsers and phones, each on its own. Never throws and never holds up the call for long. */
export async function ringDevices(rung: readonly RungPhone[], call: RingingPush) {
  if (!rung.length || emulated()) return;
  const failure = (event: string) => (error: unknown) => { console.warn(JSON.stringify({event, codes: [error instanceof WorkspaceError ? error.code : "unavailable"]})); };
  const browsers = async () => {
    const {failed} = await send(call.organizationId, await devicesOf(call.organizationId, rung.map(person => person.membershipId)), callMessage(call));
    if (failed.length) console.warn(JSON.stringify({event: "push.ring_failed", codes: failed}));
  };
  const work = Promise.all([browsers().catch(failure("push.ring_failed")), ringMobileDevices(rung, call).catch(failure("push.ring_phones_failed"))]);
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([work, new Promise<unknown>(done => { timer = setTimeout(done, SEND_LIMIT_MS); })]);
  clearTimeout(timer);
}

/** Signing out ends every session of the person, so none of their browsers is called any more. Never blocks signing out. */
export async function forgetDevicesOfUser(uid: string) {
  try { await asServer("RemoveWebPushDevicesOfUser", dc => sdk.removeWebPushDevicesOfUser(dc, {uid})); }
  catch { console.warn(JSON.stringify({event: "push.forget_failed"})); }
}
