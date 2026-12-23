"use client";

import { firebaseWebConfig } from "@/lib/firebase/client";
import { communicationsSend } from "@/modules/communications/client";

/*
 * Call alerts on this browser (docs/VIDEO_CALLS.md#push). The person turns them on themselves; after that every visit
 * registers the browser again, so a new token, another company or another sign-in on this device is picked up.
 */

export type AlertState = "loading" | "unsupported" | "install" | "blocked" | "off" | "on";
const CHOICE = "estateos:call-alerts";

let state: AlertState = "loading", token: string | null = null;
const listeners = new Set<() => void>();
function set(next: AlertState) { state = next; for (const listener of listeners) listener(); }
export const alertState = () => state;
export function watchAlertState(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; }

const remembered = () => { try { return localStorage.getItem(CHOICE) === "on"; } catch { return false; } };
function remember(on: boolean) { try { if (on) localStorage.setItem(CHOICE, "on"); else localStorage.removeItem(CHOICE); } catch { /* private window */ } }

const isApplePhone = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
function possible(): Exclude<AlertState, "loading" | "off" | "on"> | null {
  // On an iPhone or iPad these exist only once EstateOS is on the home screen.
  if (!("serviceWorker" in navigator && "PushManager" in window && "Notification" in window)) return isApplePhone() ? "install" : "unsupported";
  return Notification.permission === "denied" ? "blocked" : null;
}

async function messaging() {
  const [{getApps, initializeApp}, library] = await Promise.all([import("firebase/app"), import("firebase/messaging")]);
  const config = firebaseWebConfig();
  // The sender id is the second part of a web app id (1:<sender>:web:<id>).
  const app = getApps().find(item => item.name === "estateos-push") ?? initializeApp({...config, messagingSenderId: config.appId!.split(":")[1]}, "estateos-push");
  return {library, instance: library.getMessaging(app)};
}

async function activeWorker() {
  await navigator.serviceWorker.register("/push-sw.js", {scope: "/", updateViaCache: "none"});
  return Promise.race([navigator.serviceWorker.ready, new Promise<never>((_, fail) => setTimeout(() => fail(new Error("Call alerts could not start. Reload the page and try again.")), 15_000))]);
}

async function register(organizationId: string) {
  const [{library, instance}, worker] = await Promise.all([messaging(), activeWorker()]);
  token = await library.getToken(instance, {serviceWorkerRegistration: worker});
  await communicationsSend("/api/push/devices", organizationId, "POST", {token}, "Call alerts could not be turned on.");
}

/** On every visit: what this browser can do, and a quiet renewal if alerts are on. */
export async function syncAlerts(organizationId: string) {
  const problem = possible();
  if (problem) { set(problem); return; }
  if (!remembered() || Notification.permission !== "granted") { set("off"); return; }
  set("on");
  try { await register(organizationId); } catch { /* offline for a moment; the last registration still stands */ }
}

/** Runs in the click itself: browsers show their question only then. */
export async function turnOnAlerts(organizationId: string) {
  const answer = await Notification.requestPermission();
  if (answer !== "granted") { set(answer === "denied" ? "blocked" : "off"); return false; }
  try { await register(organizationId); }
  catch (error) {
    // Firebase's own messages are for developers.
    if (error instanceof Error && "code" in error && String(error.code).startsWith("messaging/")) throw new Error("This browser's notification service did not answer. Check your connection and try again.");
    throw error;
  }
  remember(true); set("on");
  return true;
}

export async function turnOffAlerts(organizationId: string) {
  const {library, instance} = await messaging();
  const current = token ?? await library.getToken(instance, {serviceWorkerRegistration: await activeWorker()});
  await communicationsSend("/api/push/devices", organizationId, "DELETE", {token: current}, "Call alerts could not be turned off.");
  remember(false); token = null; set("off");
  await library.deleteToken(instance).catch(() => undefined);
}

export async function testAlerts(organizationId: string) {
  if (!token) await register(organizationId);
  await communicationsSend("/api/push/test", organizationId, "POST", {token}, "The test could not be sent.");
}
