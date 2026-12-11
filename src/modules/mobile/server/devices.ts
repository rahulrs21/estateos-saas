import "server-only";

import { z } from "zod";
import { asMember, sdk } from "@/modules/communications/server/data";
import { crmMutationContext } from "@/modules/leads/server/crm-service";
import { validateInput } from "@/modules/organizations/server/validation";
import { deviceId } from "../push-delivery";

/*
 * The phones that receive a member's push notifications (docs/MOBILE_APP.md#push). Both operations
 * run as the signed-in member, so the database checks the membership; the company is the one the
 * server resolved from the session, checked against the app's x-estateos-organization header.
 */

/** FCM registration tokens: letters, digits, colons, dashes and underscores. */
const tokenSchema = z.string().trim().min(20).max(512).regex(/^[A-Za-z0-9:_-]+$/, "This device token is not valid.");

const registerSchema = z.strictObject({
  token: tokenSchema,
  platform: z.enum(["ANDROID", "IOS"]),
  appVersion: z.string().trim().min(1).max(32).regex(/^[0-9A-Za-z.+-]+$/),
});
const unregisterSchema = z.strictObject({ token: tokenSchema });

export async function registerDevice(input: unknown, expectedOrganizationId: string | null) {
  const context = await crmMutationContext(expectedOrganizationId);
  const { token, platform, appVersion } = validateInput(registerSchema, input);
  const id = deviceId(token);
  await asMember(context, "RegisterMobileDevice", (dc, options) => sdk.registerMobileDevice(dc, {
    organizationId: context.organizationId, id, token, platform: sdk.MobilePlatform[platform], appVersion,
  }, options));
  return { registered: true };
}

export async function unregisterDevice(input: unknown, expectedOrganizationId: string | null) {
  const context = await crmMutationContext(expectedOrganizationId);
  const { token } = validateInput(unregisterSchema, input);
  await asMember(context, "UnregisterMobileDevice", (dc, options) => sdk.unregisterMobileDevice(dc, { organizationId: context.organizationId, id: deviceId(token) }, options));
  return { registered: false };
}
