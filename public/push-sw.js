/*
 * EstateOS push notifications (docs/VIDEO_CALLS.md#push). Runs while EstateOS is closed or the phone is locked. It
 * handles notifications only: it never intercepts or stores pages. While a call rings it alerts again every few
 * seconds and asks EstateOS whether the call is still ringing, so it stops when someone answers or hangs up.
 */
const CALL_TAG = "estateos-call", AGAIN_MS = 5000, LONGEST_RING_MS = 60000;
const ID = /^[0-9a-f-]{36}$/i;
const ICON = {icon: "/app-icons/icon-192.png", badge: "/app-icons/badge-96.png"};
const wait = milliseconds => new Promise(done => setTimeout(done, milliseconds));

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", event => event.waitUntil(self.clients.claim()));

/** Staff pages of EstateOS; not a client's call page or an agency's website. */
async function staffPages() {
  const pages = await self.clients.matchAll({type: "window", includeUncontrolled: true});
  return pages.filter(page => !/^\/(call|site|embed|forms)(\/|$)/.test(new URL(page.url).pathname));
}

/** Asks the open pages to ring at once. A page that is frozen, as on a phone in the background, does not answer. */
async function askPages(callId) {
  const answers = await Promise.all((await staffPages()).map(page => Promise.race([
    new Promise(done => { const {port1, port2} = new MessageChannel(); port1.onmessage = event => done(event.data); page.postMessage({type: "estateos-call-ringing", callId}, [port2]); }),
    wait(1200).then(() => null),
  ])));
  return {visible: answers.some(answer => answer?.visible), sound: answers.some(answer => answer?.sound)};
}

/** true or false when EstateOS answered; null when it could not say (offline, or signed out). */
async function stillRinging(callId) {
  try {
    const response = await fetch("/api/video/ringing", {credentials: "same-origin", cache: "no-store"});
    if (!response.ok) return null;
    return (await response.json()).data.some(call => call.id === callId);
  } catch { return null; }
}

async function ring({callId, organizationId, from, ringUntil}) {
  if (!ID.test(callId ?? "") || !ID.test(organizationId ?? "")) return;
  const name = from || "A colleague";
  // A phone's clock can be wrong. The push itself is dropped after the ring, so at least one alert is always right.
  const end = Date.now() + Math.min(LONGEST_RING_MS, Math.max(10000, Date.parse(ringUntil) - Date.now() || 0));
  const page = await askPages(callId);
  const close = async () => { for (const shown of await self.registration.getNotifications({tag: CALL_TAG})) if (shown.data?.callId === callId) shown.close(); };
  const quiet = page.visible || page.sound;
  const show = again => self.registration.showNotification(`${name} is calling`, {
    ...ICON, body: "Video call. Tap to answer.", tag: CALL_TAG, renotify: again && !quiet, requireInteraction: true, data: {callId, organizationId},
    ...(quiet ? {silent: true} : {vibrate: [500, 250, 500, 250, 500]}),
    actions: [{action: "answer", title: "Answer"}, {action: "decline", title: "Decline"}],
  });
  if (page.visible) {
    // EstateOS is on the screen and rings itself. Safari must still show something for every push, so it goes at once.
    if (!("vibrate" in Notification.prototype)) { await show(false); await close(); }
    return;
  }
  await show(true);
  for (;;) {
    await wait(Math.min(AGAIN_MS, Math.max(0, end - Date.now())));
    const over = Date.now() >= end - 500, answer = over ? null : await stillRinging(callId);
    // Looked at last, so an alert swiped away during the question does not come back.
    const shown = (await self.registration.getNotifications({tag: CALL_TAG})).filter(item => item.data?.callId === callId);
    if (!shown.length) return; // tapped, swiped away, or replaced by another call
    if (over) break;
    if (answer === false) { await close(); return; }
    if (!quiet) await show(true);
  }
  await self.registration.showNotification("Missed video call", {...ICON, body: `${name} called you.`, tag: CALL_TAG, silent: true, data: {}});
}

self.addEventListener("push", event => event.waitUntil((async () => {
  let data = {};
  try { data = event.data.json().data ?? {}; } catch { /* not one of ours */ }
  if (data.kind === "call") return ring(data);
  return self.registration.showNotification("EstateOS", {...ICON, body: data.kind === "test" ? "Call alerts work on this device." : "Open EstateOS to see what is new.", tag: "estateos-info", data: {}});
})()));

async function decline({callId, organizationId}) {
  const {csrfToken} = await (await fetch("/api/auth/csrf", {credentials: "same-origin", cache: "no-store"})).json();
  await fetch(`/api/video/calls/${callId}/decline`, {
    method: "POST", credentials: "same-origin", body: "{}", headers: {"Content-Type": "application/json", "X-CSRF-Token": csrfToken, "X-EstateOS-Organization": organizationId},
  });
}

/** Uses an open EstateOS window if there is one. The page moves itself, so a call it is already in continues. */
async function open(path) {
  const [page] = (await staffPages()).sort((a, b) => Number(b.focused) - Number(a.focused));
  if (page) {
    try { const shown = await page.focus(); shown.postMessage({type: "estateos-open", path}); return; } catch { /* open a new one */ }
  }
  await self.clients.openWindow(path);
}

self.addEventListener("notificationclick", event => {
  const call = event.notification.data ?? {};
  event.notification.close();
  if (event.action === "decline") event.waitUntil(decline(call).catch(() => undefined));
  else event.waitUntil(open(ID.test(call.callId ?? "") ? `/video/${call.callId}` : "/video"));
});
