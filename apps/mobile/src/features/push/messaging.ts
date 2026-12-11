import type * as MessagingModule from "@react-native-firebase/messaging";
import { PermissionsAndroid, Platform } from "react-native";

/*
 * Firebase Cloud Messaging on the phone (docs/MOBILE_APP.md#push). Loaded only when the installed
 * build includes it, so an older development build keeps working without push.
 */

let cached: typeof MessagingModule | null | undefined;

export function messagingModule(): typeof MessagingModule | null {
  if (cached === undefined) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports -- loaded only when the native module exists
      const module = require("@react-native-firebase/messaging") as typeof MessagingModule;
      module.getMessaging();
      cached = module;
    } catch {
      cached = null;
    }
  }
  return cached;
}

export type PushPermission = "granted" | "denied" | "undetermined" | "unavailable";

/** Whether the phone shows this app's notifications, without asking. */
export async function pushPermission(): Promise<PushPermission> {
  const module = messagingModule();
  if (!module) return "unavailable";
  if (Platform.OS === "android") {
    if (Number(Platform.Version) < 33) return "granted";
    return (await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS)) ? "granted" : "undetermined";
  }
  const status = await module.hasPermission(module.getMessaging());
  if (status === module.AuthorizationStatus.AUTHORIZED || status === module.AuthorizationStatus.PROVISIONAL) return "granted";
  return status === module.AuthorizationStatus.DENIED ? "denied" : "undetermined";
}

/** Asks the person (only after they chose to turn notifications on). */
export async function askPushPermission(): Promise<boolean> {
  const module = messagingModule();
  if (!module) return false;
  if (Platform.OS === "android") {
    if (Number(Platform.Version) < 33) return true;
    return (await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS)) === PermissionsAndroid.RESULTS.GRANTED;
  }
  const status = await module.requestPermission(module.getMessaging());
  return status === module.AuthorizationStatus.AUTHORIZED || status === module.AuthorizationStatus.PROVISIONAL;
}

export async function pushToken(): Promise<string | null> {
  const module = messagingModule();
  if (!module) return null;
  const messaging = module.getMessaging();
  if (Platform.OS === "ios") await module.registerDeviceForRemoteMessages(messaging);
  return module.getToken(messaging);
}
