import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { deleteApp, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { localDataConnect } from "../scripts/sql-connect-local.mjs";
import { fixture as f } from "./fixtures/sql-connect-fixtures.mjs";

// Phase 10A and 10B against the real app: booking, moving and seeing viewings as the agent, a manager, the owner and another company, and the client's booking link.
// Run through `npm run test:calendar:e2e`. Synthetic people on isolated emulators.
const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const workspace = process.env.ESTATEOS_E2E_WORKSPACE, executable = process.env.ESTATEOS_TEST_BROWSER, authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST;
if (!workspace || !executable || !authHost?.startsWith("127.0.0.1:") || process.env.GCLOUD_PROJECT !== "demo-estateos-test") throw new Error("Run npm run test:calendar:e2e; this script needs the isolated emulators it starts.");
if (process.env.DATA_CONNECT_EMULATOR_HOST !== "127.0.0.1:19999") throw new Error("Refusing to reset an unexpected SQL Connect emulator.");
writeFileSync(join(workspace, "tests-started"), new Date().toISOString());
const screens = join(workspace, "screens");
mkdirSync(screens, {recursive: true});
const pause = ms => new Promise(done => setTimeout(done, ms));
const password = "e2e-only-" + randomUUID();
let checks = 0;
/** Test-only secrets, made for this run and given to the isolated test server only. */
const workerSecret = randomBytes(36).toString("base64url");
const pass = message => { checks++; console.log(`✔ ${message}`); };

const BUCKET = "demo-estateos-test.appspot.com";
const {apps: sqlApps, dc} = localDataConnect();
const seed = readFileSync(join(root, "dataconnect", "seed_data.gql"), "utf8");
for (const operationName of ["ResetEstateOSIntegrations", "ResetEstateOSWebsites", "ResetEstateOS", "SeedEstateOS"]) await dc.executeGraphql(seed, {operationName});
const authApp = initializeApp({projectId: "demo-estateos-test"}, "calendar-e2e-auth");
for (const uid of ["owner-a", "agent-a", "manager-a", "owner-b"]) await getAuth(authApp).createUser({uid, email: `${uid}@example.test`, password, emailVerified: true});
async function idToken(uid) {
  const response = await fetch(`http://${authHost}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-key`, {
    method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify({email: `${uid}@example.test`, password, returnSecureToken: true}),
  });
  const body = await response.json();
  if (!body.idToken) throw new Error("Auth emulator sign-in failed for " + uid);
  return body.idToken;
}

const reservation = createServer();
await new Promise(done => reservation.listen(0, "127.0.0.1", done));
const port = reservation.address().port;
await new Promise(done => reservation.close(done));
const origin = `http://127.0.0.1:${port}`;
let serverLog = "";
const server = spawn(process.execPath, [join(root, "node_modules/next/dist/bin/next"), "dev", "--hostname", "127.0.0.1", "--port", String(port)], {
  cwd: root, windowsHide: true, stdio: ["ignore", "pipe", "pipe"],
  env: {
    ...process.env, NEXT_TELEMETRY_DISABLED: "1", NODE_ENV: "test", __NEXT_PROCESSED_ENV: "true", ESTATEOS_NEXT_DIST_DIR: ".tmp/ai-e2e/next", ESTATEOS_TSCONFIG_PATH: ".tmp/ai-e2e/tsconfig.json",
    APP_ORIGIN: origin, FIREBASE_PROJECT_ID: "demo-estateos-test", NEXT_PUBLIC_FIREBASE_PROJECT_ID: "demo-estateos-test", NEXT_PUBLIC_FIREBASE_API_KEY: "demo-key", NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: "127.0.0.1", NEXT_PUBLIC_FIREBASE_APP_ID: "demo-app",
    RATE_LIMIT_BACKEND: "sql-connect", FIREBASE_STORAGE_BUCKET: BUCKET, AUTOMATION_WORKER_SECRET: workerSecret, INBOX_TOKEN_ENCRYPTION_KEY: randomBytes(32).toString("base64"),
  },
});
for (const stream of [server.stdout, server.stderr]) stream.on("data", data => { serverLog = (serverLog + data).slice(-30000); });
function stop(child) {
  if (!child || child.exitCode !== null) return;
  if (process.platform === "win32") { try { execFileSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], {stdio: "ignore", windowsHide: true}); } catch { /* stopped */ } }
  else child.kill("SIGKILL");
}
async function serverReady() {
  for (let attempt = 0; ; attempt++) {
    if (server.exitCode !== null) throw new Error("Next.js exited: " + serverLog);
    try { if ((await fetch(origin + "/api/auth/csrf", {signal: AbortSignal.timeout(5000)})).ok) return; } catch { /* compiling */ }
    if (attempt > 300) throw new Error("Next.js did not start: " + serverLog);
    await pause(500);
  }
}

// ---------------------------------------------------------------- browser (CDP)
const profile = join(workspace, "browser-profile");
mkdirSync(profile, {recursive: true});
const browser = spawn(executable, ["--headless=new", "--disable-gpu", "--no-proxy-server", "--no-first-run", "--disable-default-apps",
  "--disable-background-networking", "--disable-component-update", "--remote-debugging-port=0", "--user-data-dir=" + profile, "about:blank"], {windowsHide: true, stdio: "ignore"});
let socket, sequence = 0, currentPath = "";
const requests = new Map();
const exceptions = [];
function command(method, params = {}, timeout = 60000) {
  return new Promise((resolveCommand, reject) => {
    const id = ++sequence;
    const timer = setTimeout(() => { requests.delete(id); reject(new Error("Browser timeout: " + method)); }, timeout);
    requests.set(id, {resolve: value => { clearTimeout(timer); resolveCommand(value); }, reject: error => { clearTimeout(timer); reject(error); }});
    socket.send(JSON.stringify({id, method, params}));
  });
}
async function evaluate(expression, timeout = 60000) {
  const result = await command("Runtime.evaluate", {expression, returnByValue: true, awaitPromise: true}, timeout);
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
  return result.result.value;
}
async function waitFor(expression, description, attempts = 300) {
  for (let attempt = 0; attempt < attempts; attempt++) {
    try { if (await evaluate(expression)) return; } catch { /* navigating */ }
    await pause(200);
  }
  const text = await evaluate("document.body?.innerText ?? ''").catch(() => "");
  throw new Error(`Timed out waiting for ${description}: ${text.slice(0, 1500)}\n--- browser errors ---\n${exceptions.slice(-6).join("\n").slice(0, 3000)}\n--- server ---\n${serverLog.slice(-3000)}`);
}
async function load(path, ready, viewport = {width: 1440, height: 1000, mobile: false}) {
  await command("Emulation.setDeviceMetricsOverride", {width: viewport.width, height: viewport.height, deviceScaleFactor: 1, mobile: viewport.mobile});
  currentPath = path;
  await command("Page.navigate", {url: origin + path});
  await waitFor(`document.readyState === "complete"`, `navigation to ${path}`);
  if (ready) await waitFor(ready, `${path} content`);
  await pause(500);
}
async function screenshot(label) {
  const result = await command("Page.captureScreenshot", {format: "png"});
  writeFileSync(join(screens, `${label}.png`), Buffer.from(result.data, "base64"));
}
async function clickText(label, selector = "button,a") {
  await evaluate(`(()=>{const e=[...document.querySelectorAll(${JSON.stringify(selector)})].find(e=>e.textContent.trim().startsWith(${JSON.stringify(label)})&&!e.disabled);if(!e)throw Error('Missing control: '+${JSON.stringify(label)});e.scrollIntoView({block:'center'});e.click();})()`);
}
async function api(path, init = {}) {
  return evaluate(`(async()=>{const init=${JSON.stringify(init)};
    if(init.method&&init.method!=='GET'){const c=await (await fetch('/api/auth/csrf')).json();init.headers={'Content-Type':'application/json',...(init.headers||{}),'X-CSRF-Token':c.csrfToken};}
    const r=await fetch(${JSON.stringify(path)},init);let body=null;const text=await r.text();try{body=JSON.parse(text)}catch{body=text}
    return {status:r.status,body};})()`, 240000);
}
async function signIn(uid) {
  await command("Network.clearBrowserCookies");
  await load("/api/auth/session");
  const token = await idToken(uid);
  const result = await evaluate(`(async()=>{const c=await (await fetch('/api/auth/csrf')).json();
    const r=await fetch('/api/auth/session',{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':c.csrfToken},body:JSON.stringify({idToken:${JSON.stringify(token)}})});
    return {status:r.status,body:await r.json()};})()`);
  assert.equal(result.status, 200, `session for ${uid}: ${JSON.stringify(result.body)}`);
  await load("/onboarding/company?select=1", "[...document.querySelectorAll('button')].some(b=>b.textContent.includes('Open workspace')) || document.body.innerText.includes('Signed in as')");
  if (!await evaluate("[...document.querySelectorAll('button')].some(b=>b.textContent.includes('Open workspace'))")) return;
  await evaluate(`(()=>{const s=document.querySelector('form select');if(s&&!s.value){const o=[...s.options].find(o=>o.value);Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(s,o.value);s.dispatchEvent(new Event('change',{bubbles:true}));}})()`);
  await pause(300);
  await clickText("Open workspace", "button");
  await waitFor("!location.pathname.startsWith('/onboarding')", "the selected workspace");
}

let failure;
try {
  await serverReady();
  let devtoolsPort;
  for (let attempt = 0; attempt < 150 && !devtoolsPort; attempt++) {
    try { devtoolsPort = Number(readFileSync(join(profile, "DevToolsActivePort"), "utf8").split("\n")[0]) || undefined; } catch { /* starting */ }
    if (!devtoolsPort) await pause(100);
  }
  if (!devtoolsPort) throw new Error("The isolated test browser did not start.");
  const target = await (await fetch(`http://127.0.0.1:${devtoolsPort}/json/new?about:blank`, {method: "PUT"})).json();
  socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((done, reject) => { socket.addEventListener("open", done, {once: true}); socket.addEventListener("error", reject, {once: true}); });
  socket.addEventListener("message", event => {
    const message = JSON.parse(event.data);
    if (message.id) {
      const pending = requests.get(message.id);
      if (!pending) return;
      requests.delete(message.id);
      if (message.error) pending.reject(new Error(JSON.stringify(message.error))); else pending.resolve(message.result);
    } else if (message.method === "Runtime.exceptionThrown") exceptions.push(`${currentPath}: ${(message.params.exceptionDetails.exception?.description ?? message.params.exceptionDetails.text).split("\n")[0]}`);
  });
  await command("Page.enable"); await command("Runtime.enable"); await command("Network.enable");

  const org = f.orgA, agent = f.memberAgentA;
  const send = (path, body = {}, organization = org) => api(path, {method: "POST", headers: {"X-EstateOS-Organization": organization}, body: JSON.stringify(body)});
  const fill = (selector, value) => evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});if(!e)throw Error('Missing '+${JSON.stringify(selector)});const type=e.tagName==='SELECT'?HTMLSelectElement:e.tagName==='TEXTAREA'?HTMLTextAreaElement:HTMLInputElement;Object.getOwnPropertyDescriptor(type.prototype,'value').set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event(e.tagName==='SELECT'?'change':'input',{bubbles:true}));})()`);
  const inputOf = label => evaluate(`[...document.querySelectorAll('[role=dialog] label')].find(l=>l.textContent.trim().startsWith(${JSON.stringify(label)}))?.htmlFor`);
  /** Fills the field with this label, as a person finds it. */
  const field = async (label, value) => { const id = await inputOf(label); assert.ok(id, `field ${label}`); await fill(`[id=${JSON.stringify(id)}]`, value); };
  const valueOf = async label => evaluate(`document.getElementById(${JSON.stringify(await inputOf(label))}).value`);
  const seen = value => `document.body.innerText.includes(${JSON.stringify(value)})`;
  const phone = {width: 390, height: 844, mobile: true};
  const dialogButton = label => clickText(label, "[role=dialog] button");
  const open = "!!document.querySelector('[role=dialog] form')", closed = "!document.querySelector('[role=dialog]')";
  const GRID = "[data-testid=calendar-grid]", grid = `!!document.querySelector('${GRID}')`;
  /** Cards in the grid whose spoken description contains the words. */
  const cards = words => evaluate(`[...document.querySelectorAll('${GRID} button')].map(b=>b.getAttribute('aria-label')).filter(l=>l.includes(${JSON.stringify(words)}))`);
  const card = words => `[...document.querySelectorAll('${GRID} button')].some(b=>b.getAttribute('aria-label').includes(${JSON.stringify(words)}))`;
  const viewings = async () => (await dc.executeGraphql("query ($o: UUID!, $l: UUID!) { leadPropertyViewings(where: {organizationId: {eq: $o}, leadId: {eq: $l}}, orderBy: [{createdAt: ASC}]) {id scheduledAt durationMinutes customerConfirmation updatedAt} }", {variables: {o: org, l: lead}})).data.leadPropertyViewings;
  // Next week, so every time is ahead whatever today is. Days are Dubai days.
  const day = offset => { const now = new Date(Date.now() + 4 * 3_600_000), monday = now.getTime() - (now.getUTCDay() + 6) % 7 * 86_400_000 + 7 * 86_400_000; return new Date(monday + offset * 86_400_000).toISOString().slice(0, 10); };
  const dubai = (date, time) => new Date(`${date}T${time}:00+04:00`).toISOString(), monday = day(0), tuesday = day(1), wednesday = day(2);
  const at = `/calendar?view=week&date=${monday}`;

  const lead = randomUUID(), unitId = randomUUID(), people = {createdByUid: "owner-a", updatedByUid: "owner-a"};
  await dc.executeGraphql("mutation ($data: Lead_Data!) { lead_insert(data: $data) }", {variables: {data: {organizationId: org, id: lead, fullName: "Sara Example", status: "QUALIFIED", assignedMembershipId: agent, phone: "+971500000001", ...people}}});
  await dc.executeGraphql("mutation ($data: Property_Data!) { property_insert(data: $data) }", {variables: {data: {organizationId: org, id: unitId, propertyReference: "MARINA-1204", community: "Dubai Marina", propertyType: "APARTMENT", inventoryStatus: "AVAILABLE", assignedMembershipId: agent, ...people}}});

  // ------------------------------------------------------------ booking
  await load("/api/auth/csrf");
  for (const path of [`/api/leads/${lead}/viewings/${randomUUID()}/move`, "/api/calendar/blocks", "/api/calendar/hours"]) assert.equal((await send(path)).status, 401, path);
  await signIn("agent-a");
  await load(at, grid); await screenshot("calendar-empty");
  await clickText("Book viewing", "button"); await waitFor("!!document.querySelector('[role=dialog] input[type=search]')", "the client search");
  const choose = async () => { await field("Client", "Sara"); await dialogButton("Search"); await waitFor("[...document.querySelectorAll('[role=dialog] li button')].some(b=>b.textContent==='Sara Example')", "the client"); await clickText("Sara Example", "[role=dialog] li button"); };
  await choose(); await waitFor(seen("has no available property on their shortlist"), "the way to add a property");
  /** The section stands right under the sticky bar of the lead's sections, not behind it. */
  const under = id => `(()=>{const e=document.getElementById(${JSON.stringify(id)}),n=document.querySelector('nav[aria-label="Lead sections"]');if(!e||!n)return false;const gap=e.getBoundingClientRect().top-n.getBoundingClientRect().bottom;return gap>=0&&gap<90;})()`;
  await clickText("Open the lead", "[role=dialog] a"); await waitFor(`location.hash === "#lead-shortlist" && ${under("lead-shortlist")}`, "the shortlist in view"); await pause(1500); assert.ok(await evaluate(under("lead-shortlist")), "it stays there while the rest loads"); await screenshot("calendar-open-lead");
  await load(`/leads/${lead}#lead-shortlist`, under("lead-shortlist"), phone); await pause(1000); assert.ok(await evaluate(under("lead-shortlist")), "on a phone too");
  assert.equal((await send(`/api/leads/${lead}/properties`, {propertyId: unitId, status: "SAVED"})).status, 200);
  await load(at, grid); await clickText("Book viewing", "button"); await waitFor("!!document.querySelector('[role=dialog] input[type=search]')", "the client search");
  await choose(); await waitFor(open + " && document.querySelectorAll('[role=dialog] select').length === 4", "the viewing form");
  await field("Date and time", `${monday}T10:00`); await field("Length", "90"); await field("Viewing notes", "Ask the guard for the key"); await screenshot("calendar-book");
  await dialogButton("Schedule viewing"); await waitFor(closed + " && " + card("Viewing: Sara Example"), "the new viewing on the calendar");
  assert.deepEqual(await cards("Sara Example"), ["Viewing: Sara Example, 10:00 AM to 11:30 AM, MARINA-1204, Dubai Marina"]);
  await evaluate(`[...document.querySelectorAll('${GRID} button')].find(b=>b.getAttribute('aria-label').includes('Sara Example')).click()`); await waitFor(seen("Ask the guard for the key"), "the notes in the popup"); await screenshot("calendar-notes"); await command("Input.dispatchKeyEvent", {type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27}); await waitFor(closed, "the closed popup");
  pass("An agent books a viewing from the calendar, for a client's shortlisted property, and sees its notes there");

  // ------------------------------------------------------------ an empty place, and a clash
  const point = (date, hour) => evaluate(`(()=>{const c=document.querySelector('${GRID} [data-day="${date}"]').getBoundingClientRect();return {x:c.left+c.width/2,y:c.top+${hour}*48+4};})()`);
  const press = async ({x, y}) => { for (const type of ["mousePressed", "mouseReleased"]) await command("Input.dispatchMouseEvent", {type, x, y, button: "left", clickCount: 1}); };
  await press(await point(tuesday, 14)); await waitFor("!!document.querySelector('[role=dialog] input[type=search]')", "booking from an empty place");
  await choose(); await waitFor(open + " && document.querySelectorAll('[role=dialog] select').length === 4", "the viewing form");
  assert.equal(await valueOf("Date and time"), `${tuesday}T14:00`, "the place that was clicked");
  await field("Date and time", `${monday}T11:00`); await dialogButton("Schedule viewing");
  await waitFor(seen("The agent is busy at this time, and the property already has a viewing then."), "the clash"); await screenshot("calendar-clash");
  assert.equal((await viewings()).length, 1, "nothing is saved before the person decides");
  await field("Date and time", `${monday}T11:15`); await waitFor("[...document.querySelectorAll('[role=dialog] button')].some(b=>b.textContent==='Schedule viewing')", "a new time to ask again");
  await dialogButton("Schedule viewing"); await waitFor(seen("The agent is busy at this time"), "the second clash");
  await dialogButton("Book anyway"); await waitFor(closed + " && " + card("11:15 AM to 12:15 PM"), "the second viewing");
  pass("Two bookings at once are a warning, and the person may book anyway");

  // ------------------------------------------------------------ moving
  const first = (await viewings())[0];
  await dc.executeGraphql("mutation ($o: UUID!, $id: UUID!) { leadPropertyViewing_update(key: {organizationId: $o, id: $id}, data: {customerConfirmation: CONFIRMED}) }", {variables: {o: org, id: first.id}});
  await load(at, card("10:00 AM"));
  const drop = await point(wednesday, 15);
  await evaluate(`(()=>{const b=[...document.querySelectorAll('${GRID} button')].find(b=>b.getAttribute('aria-label').includes('10:00 AM')),r=b.getBoundingClientRect(),t=document.querySelector('${GRID} [data-day="${wednesday}"]'),d=new DataTransfer(),e=(n,x,y)=>new DragEvent(n,{bubbles:true,cancelable:true,dataTransfer:d,clientX:x,clientY:y});
    b.dispatchEvent(e('dragstart',r.left+5,r.top+4));t.dispatchEvent(e('dragover',${drop.x},${drop.y}));t.dispatchEvent(e('drop',${drop.x},${drop.y}));b.dispatchEvent(e('dragend',0,0));})()`);
  await waitFor(open, "the move form"); assert.equal(await valueOf("Date and time"), `${wednesday}T15:00`); await screenshot("calendar-move");
  assert.equal(Date.parse((await viewings())[0].scheduledAt), Date.parse(dubai(monday, "10:00")), "dropping alone moves nothing");
  await dialogButton("Save new time"); await waitFor(closed + " && " + card("3:00 PM to 4:30 PM"), "the moved viewing");
  const moved = (await viewings())[0];
  assert.deepEqual([Date.parse(moved.scheduledAt), moved.durationMinutes, moved.customerConfirmation], [Date.parse(dubai(wednesday, "15:00")), 90, "PENDING"]);
  await load(`/leads/${lead}`, seen("Viewing appointments")); await waitFor("document.body.textContent.includes('Moved from')", "the move in the lead's history");
  assert.ok(await evaluate("document.querySelector('#lead-viewings').textContent.includes('1 hour 30 minutes')"));
  await evaluate("[...document.querySelectorAll('#lead-viewings button')].find(b=>b.textContent.trim()==='Change time').click()"); await waitFor(open, "changing the time on the lead"); await dialogButton("Cancel"); await waitFor(closed, "the closed form");
  // The lead's own form: the same booking and warning, then recording what happened.
  await clickText("Schedule viewing", "button"); await waitFor(open, "scheduling on the lead"); await field("Date and time", `${wednesday}T16:00`); await dialogButton("Schedule viewing");
  await waitFor(seen("The agent is busy at this time"), "the clash on the lead"); await field("Date and time", `${day(4)}T16:00`); await dialogButton("Schedule viewing");
  await waitFor(closed + " && document.querySelectorAll('#lead-viewings li').length === 3", "the viewing on the lead");
  await clickText("Update viewing", "#lead-viewings li button"); await waitFor(open, "the update form"); await field("Viewing status", "CANCELLED"); await dialogButton("Save viewing");
  await waitFor(closed + " && document.querySelector('#lead-viewings li').textContent.includes('cancelled')", "the cancelled viewing");
  await load(`/calendar?view=week&date=${monday}`, card("3:00 PM to 4:30 PM")); assert.equal((await cards("Sara Example")).length, 2, "a cancelled viewing leaves the calendar");
  const stale = await send(`/api/leads/${lead}/viewings/${first.id}/move`, {scheduledAt: dubai(tuesday, "09:00"), durationMinutes: 60, expectedUpdatedAt: first.updatedAt});
  assert.equal(stale.status, 409); assert.notEqual(stale.body.error.code, "VIEWING_CLASH", "someone else's change is not a clash");
  pass("Dragging asks first, then moves the viewing, and the lead keeps the old and new time");

  // ------------------------------------------------------------ outside working hours
  const hours = "outside the agent's working hours (9:00 AM to 6:00 PM)", before = (await viewings()).length;
  await load(at, grid); await clickText("Book viewing", "button"); await waitFor("!!document.querySelector('[role=dialog] input[type=search]')", "the client search"); await choose(); await waitFor("[...document.querySelectorAll('[role=dialog] label')].some(l=>l.textContent.startsWith('Date and time'))", "the viewing form");
  await field("Date and time", `${tuesday}T18:20`); await dialogButton("Schedule viewing"); await waitFor(seen(`This time is ${hours}.`), "the working hours warning"); await screenshot("calendar-hours-warning");
  assert.equal((await viewings()).length, before, "nothing is saved before the person decides");
  await dialogButton("Book anyway"); await waitFor(closed + " && " + card("6:20 PM to 7:20 PM"), "the evening viewing");
  const evening = (await viewings()).at(-1), moveTo = (date, time) => ({scheduledAt: dubai(date, time), durationMinutes: 60, expectedUpdatedAt: evening.updatedAt}), evenPath = `/api/leads/${lead}/viewings/${evening.id}/move`;
  const both = await send(`/api/leads/${lead}/viewings`, {propertyId: unitId, assignedMembershipId: agent, scheduledAt: dubai(tuesday, "18:30"), durationMinutes: 60, refuseClash: true});
  assert.deepEqual([both.status, both.body.error.code, both.body.error.message], [409, "VIEWING_CLASH", `The agent is busy at this time, and the property already has a viewing then. It is also ${hours}.`]);
  for (const [date, time, words] of [[tuesday, "17:01", hours], [tuesday, "08:59", hours], [day(6), "10:00", "on the agent's day off"]]) { const refusal = await send(evenPath, moveTo(date, time)); assert.deepEqual([refusal.status, refusal.body.error.message], [409, `This time is ${words}.`], time); }
  await load(at, card("6:20 PM")); const late = await point(wednesday, 20);
  await evaluate(`(()=>{const b=[...document.querySelectorAll('${GRID} button')].find(b=>b.getAttribute('aria-label').includes('6:20 PM')),r=b.getBoundingClientRect(),t=document.querySelector('${GRID} [data-day="${wednesday}"]'),d=new DataTransfer(),e=(n,x,y)=>new DragEvent(n,{bubbles:true,cancelable:true,dataTransfer:d,clientX:x,clientY:y});b.dispatchEvent(e('dragstart',r.left+5,r.top+4));t.dispatchEvent(e('dragover',${late.x},${late.y}));t.dispatchEvent(e('drop',${late.x},${late.y}));b.dispatchEvent(e('dragend',0,0));})()`);
  await waitFor(open, "the move form"); await dialogButton("Save new time"); await waitFor(`${seen(`This time is ${hours}.`)} && ${seen("Move anyway")}`, "the warning after a drag"); await dialogButton("Cancel"); await waitFor(closed, "the closed form");
  assert.equal((await send(evenPath, moveTo(tuesday, "17:00"))).status, 200, "a viewing may end exactly as the day ends");
  await dc.executeGraphql("mutation ($o: UUID!, $id: UUID!) { leadPropertyViewing_delete(key: {organizationId: $o, id: $id}) }", {variables: {o: org, id: evening.id}});
  pass("A time outside the agent's working hours is a warning too, with a clash in the same message, when booking, moving and dragging");

  // ------------------------------------------------------------ own time
  await load(at, grid); await clickText("Block time", "button"); await waitFor(open, "the busy time form");
  await field("Title", "Dentist secret"); await field("From", `${tuesday}T09:00`);
  assert.equal(await valueOf("To"), `${tuesday}T10:00`, "the end follows by an hour");
  await field("To", `${tuesday}T11:00`); await dialogButton("Block time"); await waitFor(closed + " && " + card("Dentist secret"), "the busy time");
  await clickText("Working hours", "button"); await waitFor(open, "the working week"); await screenshot("calendar-hours");
  await evaluate("[...document.querySelectorAll('[role=dialog] label')].find(l=>l.textContent==='Monday').click()"); await fill("[role=dialog] input[name=start-1]", "10:00");
  await dialogButton("Save hours"); await waitFor(closed, "the saved week");
  await load(at, grid); await clickText("Working hours", "button"); await waitFor(open, "the working week");
  assert.deepEqual(await evaluate("[!!document.querySelector('[role=dialog] input[name=start-0]'),document.querySelector('[role=dialog] input[name=start-1]').value]"), [false, "10:00"]);
  await dialogButton("Cancel");
  await dc.executeGraphql("mutation ($data: WorkTask_Data!) { workTask_insert(data: $data) }", {variables: {data: {organizationId: org, title: "Send the floor plan", assignedMembershipId: agent, dueAt: dubai(wednesday, "12:00"), createdByUid: "owner-a", leadId: lead}}});
  await load(at, seen("Send the floor plan")); await screenshot("calendar-week-agent");
  await evaluate("localStorage.setItem('theme','light')"); await load(at, seen("Send the floor plan")); await screenshot("calendar-week-light"); await evaluate("localStorage.removeItem('theme')");
  await load("/calendar?view=month&date=" + monday, "!!document.querySelector('[data-testid=calendar-month]')"); assert.ok(await evaluate(`${seen("Sara Example")} && ${seen("1 task")}`)); await screenshot("calendar-month");
  pass("People block time, set their week and see their tasks on the day");

  // ------------------------------------------------------------ whose details
  const page = path => evaluate(`fetch(${JSON.stringify(path)}).then(r=>r.text())`), ids = (await viewings()).flatMap(row => [row.id, row.id.replaceAll("-", "").replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/, "$1-$2-$3-$4-$5")]);
  await signIn("owner-a");
  await load(`${at}&people=${agent}`, card("Sara Example")); assert.equal((await cards("Busy")).length, 1); assert.doesNotMatch(await page(`${at}&people=${agent}`), /Dentist/, "a private title is not even sent to the owner"); assert.doesNotMatch(await evaluate(`fetch(${JSON.stringify(`${at}&people=${agent}`)},{headers:{RSC:"1"}}).then(r=>r.text())`), /Dentist/, "nor when the page changes without reloading"); assert.ok(!await evaluate(seen("Send the floor plan")));
  await load(`/calendar?view=day&date=${wednesday}&people=${f.memberOwnerA},${agent}`, card("Sara Example")); assert.equal(await evaluate(`document.querySelectorAll('${GRID} [data-member]').length`), 2); await screenshot("calendar-day-team");
  const otherUnit = randomUUID();
  await dc.executeGraphql("mutation ($p: Property_Data!, $i: LeadPropertyInterest_Data!) @transaction { property_insert(data: $p) leadPropertyInterest_insert(data: $i) }", {variables: {p: {organizationId: org, id: otherUnit, propertyReference: "AAA-0008", community: "Dubai Marina", propertyType: "APARTMENT", inventoryStatus: "AVAILABLE", ...people}, i: {organizationId: org, leadId: lead, propertyId: otherUnit, status: "SAVED", ...people}}});
  await load(at, grid); await clickText("Book viewing", "button"); await waitFor("!!document.querySelector('[role=dialog] input[type=search]')", "the client search"); await choose(); await waitFor("[...document.querySelectorAll('[role=dialog] label')].some(l=>l.textContent.startsWith('Date and time'))", "the viewing form");
  const assigned = async () => evaluate(`(()=>{const s=document.getElementById(${JSON.stringify(await inputOf("Assigned agent"))});return {value:s.value,agent:[...s.options].filter(o=>o.disabled&&o.value).map(o=>o.textContent)};})()`);
  await field("Property", otherUnit); await pause(200); const without = await assigned(); await screenshot("calendar-agent-unavailable");
  assert.equal(without.value, ""); assert.equal(without.agent.length, 1); assert.match(without.agent[0], / \(no access to this property\)$/);
  await field("Date and time", `${tuesday}T12:00`); const total = (await viewings()).length; await dialogButton("Schedule viewing"); await pause(700); assert.equal((await viewings()).length, total, "nobody is chosen for the person"); assert.ok(await evaluate(open));
  await field("Property", unitId); await pause(200); const having = await assigned(); assert.deepEqual([having.value.replaceAll("-", ""), having.agent], [agent.replaceAll("-", ""), []], "the property decides again");
  pass("The lead's agent stays in the list with the reason when they can't take the property, and nobody else is chosen silently");

  await signIn("manager-a");
  await load(`${at}&people=${agent}`, card("Busy")); assert.equal((await cards("Busy")).length, 3); await screenshot("calendar-week-manager");
  const html = await page(`${at}&people=${agent}`); assert.match(html, /busy-1/);
  assert.doesNotMatch(html, /Sara|MARINA|Dentist|floor plan|guard/); for (const id of [lead, unitId, ...ids]) assert.ok(!html.includes(id), "no hidden record's ID is sent");
  assert.ok(!await evaluate("[...document.querySelectorAll('button')].some(b=>b.textContent==='Book viewing')"));
  const move = (date, extra = {}) => ({scheduledAt: dubai(date, "16:00"), durationMinutes: 60, expectedUpdatedAt: moved.updatedAt, ...extra}), path = `/api/leads/${lead}/viewings/${first.id}/move`;
  assert.equal((await send(path, move(tuesday))).status, 403);
  await signIn("owner-b"); assert.doesNotMatch(await page(`${at}&people=${agent}`), /busy-1|Sara/);
  assert.ok((await send(path, move(tuesday), f.orgB)).status >= 400); assert.equal((await send(path, move(tuesday))).status >= 400, true);
  assert.equal(Date.parse((await viewings())[0].scheduledAt), Date.parse(dubai(wednesday, "15:00")));
  pass("Owners see appointments, managers see only busy times, another company sees nothing, and hidden details never reach the browser");

  // ------------------------------------------------------------ the booking link (10B)
  const contact = randomUUID();
  await dc.executeGraphql("mutation ($o: UUID!, $id: UUID!, $lead: UUID!) @transaction { contact_insert(data: {organizationId: $o, id: $id, fullName: \"Sara Example\", phone: \"+971500000001\", normalizedPhone: \"+971500000001\", createdByUid: \"owner-a\"}) lead_update(key: {organizationId: $o, id: $lead}, data: {contactId: $id}) }", {variables: {o: org, id: contact, lead}});
  const bookingsPath = `/api/leads/${lead}/bookings`, wanted = {propertyId: unitId, assignedMembershipId: agent, durationMinutes: 60};
  assert.ok((await send(bookingsPath, wanted, f.orgB)).status >= 400);
  await signIn("manager-a"); assert.equal((await send(bookingsPath, wanted)).status, 403);
  await signIn("agent-a"); await load(`/leads/${lead}`, seen("Saved property shortlist"));
  await clickText("Send booking link", "button"); await waitFor(open, "the booking link form"); await screenshot("booking-link-form"); await dialogButton("Create link");
  await waitFor("!!document.querySelector('[data-testid=client-message]')", "the new link"); await pause(400); await screenshot("booking-link-ready");
  const invite = await evaluate("document.querySelector('[data-testid=client-message]').textContent"), linkPath = new URL(/https?:\S+/.exec(invite)[0]).pathname;
  assert.match(invite, /^Hello Sara, please choose a time to view the apartment in Dubai Marina with /); assert.match(linkPath, /^\/viewing\/[A-Za-z0-9_-]{75}$/);
  pass("An agent makes a booking link; a manager and another company cannot");

  /** The client has no account: no cookies at all. */
  const asClient = async (ready, viewport) => { await command("Network.clearBrowserCookies"); await load(linkPath, ready, viewport); };
  const act = (body, path = linkPath) => evaluate(`fetch('/api/public'+${JSON.stringify(path.replace("/viewing/", "/viewings/"))},{method:'POST',credentials:'omit',headers:{'Content-Type':'application/json'},body:${JSON.stringify(JSON.stringify(body))}}).then(async r=>({status:r.status,body:await r.json()}))`);
  const picker = "document.querySelectorAll('form fieldset button').length > 2", request = async () => (await dc.executeGraphql("query ($o: UUID!) { viewingRequests(where: {organizationId: {eq: $o}}) {status startsAt viewingId version clientNote} }", {variables: {o: org}})).data.viewingRequests[0];
  await asClient(picker, phone); await screenshot("booking-client-phone");
  const clientPage = await page(linkPath);
  assert.doesNotMatch(clientPage, /MARINA-1204|Sara|\+9715/); for (const id of [lead, unitId, org, contact, agent]) assert.ok(!clientPage.includes(id), "the client's page carries no ID"); assert.match(clientPage, /noindex/);
  assert.ok(await evaluate("document.documentElement.scrollWidth <= innerWidth + 1"), "no sideways scrolling on a phone");
  assert.equal(await evaluate("document.querySelector('input[type=checkbox]').checked"), false, "the reminder box is never ticked for them");
  await evaluate("[...document.querySelectorAll('form fieldset')][0].querySelectorAll('button')[2].click()"); await pause(200); await evaluate("[...document.querySelectorAll('form fieldset')][1].querySelector('button').click()");
  await fill("form textarea", "Is there parking?"); await evaluate("document.querySelector('input[type=checkbox]').click()"); await clickText("Ask for this time", "button");
  await waitFor(seen("Waiting for confirmation"), "the request"); await screenshot("booking-client-waiting");
  const asked = await request(); assert.equal(asked.status, "REQUESTED"); assert.equal(asked.viewingId ?? null, null, "asking books nothing");
  const {viewingReminderAgreements: agreements} = (await dc.executeGraphql("query ($o: UUID!) { viewingReminderAgreements(where: {organizationId: {eq: $o}}) {wording normalizedPhone} }", {variables: {o: org}})).data;
  assert.equal(agreements.length, 1); assert.match(agreements[0].wording, /may send me WhatsApp reminders about my viewings\.$/); assert.equal(agreements[0].normalizedPhone, "+971500000001");
  assert.equal((await act({action: "request", startsAt: new Date(Date.now() + 3_600_000).toISOString()})).body.error.code, "TIME_TAKEN", "the server works out the free times itself");
  assert.equal((await act({action: "accept", startsAt: asked.startsAt})).status, 409, "a client cannot confirm their own request");
  const wrong = linkPath.slice(0, -1) + (linkPath.endsWith("A") ? "B" : "A");
  assert.equal((await act({action: "withdraw"}, wrong)).status, 404); assert.equal((await fetch(origin + "/api/public" + linkPath.replace("/viewing/", "/viewings/"), {method: "POST", headers: {"Content-Type": "application/json", Origin: "https://elsewhere.test"}, body: "{}"})).status, 403);
  await load(wrong, seen("This link is not valid"));
  pass("A client asks for a free time without an account; the page names no unit, client or ID, and wrong links look alike");

  await signIn("agent-a"); await load("/calendar", seen("Clients waiting for your answer")); assert.ok(await evaluate(seen("Is there parking?"))); await screenshot("booking-waiting");
  const count = (await viewings()).length;
  await clickText("Offer another time", "[data-testid=booking-request] button"); await waitFor(open, "the offer form");
  await field("Date and time", `${day(3)}T11:00`); await field("Message to the client", "The keys are there from 11."); await screenshot("booking-offer"); await dialogButton("Offer this time");
  await waitFor(closed + " && !" + seen("Clients waiting for your answer"), "the offer"); assert.equal((await viewings()).length, count);
  await asClient(seen("offers another time")); assert.ok(await evaluate(`${seen("The keys are there from 11.")} && ${seen("at 11:00 AM")}`)); await screenshot("booking-client-offer");
  await clickText("Accept this time", "button"); await waitFor(seen("Your viewing is confirmed"), "the confirmed viewing"); await screenshot("booking-client-confirmed");
  const booked = (await viewings()).at(-1); assert.equal((await viewings()).length, count + 1); assert.equal(Date.parse(booked.scheduledAt), Date.parse(dubai(day(3), "11:00"))); assert.equal(booked.customerConfirmation, "CONFIRMED");
  pass("The agent offers another time, and it is booked when the client accepts it");

  await clickText("Ask for another time", "button"); await waitFor(picker, "the times"); await evaluate("[...document.querySelectorAll('form fieldset')][0].querySelectorAll('button')[1].click()"); await pause(200); await evaluate("[...document.querySelectorAll('form fieldset')][1].querySelector('button:last-of-type').click()"); await clickText("Ask for this time", "button");
  await waitFor(seen("You still have a confirmed viewing"), "the change"); const change = await request();
  await signIn("agent-a"); await load(`/leads/${lead}`, "!!document.querySelector('#lead-viewings [data-testid=booking-request]')"); await clickText("Confirm", "[data-testid=booking-request] button");
  await waitFor("document.querySelector('[role=dialog]')?.innerText.includes('Tell Sara Example')", "the message for the client"); await pause(2500); assert.ok(await evaluate("document.querySelector('[role=dialog]')?.innerText.includes('Tell Sara Example')"), "the message stays until it is closed"); await screenshot("booking-tell");
  await dialogButton("Put in a reply"); await waitFor(seen("no conversation in the inbox yet"), "a lead without a conversation");
  await command("Input.dispatchKeyEvent", {type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27}); await waitFor(closed + " && document.querySelector('#lead-viewings [data-testid=booking-request]')?.innerText.includes('Confirmation message')", "the booked viewing on the page");
  assert.equal((await viewings()).length, count + 1, "the booked viewing moved instead of a second one"); assert.equal(Date.parse((await viewings()).at(-1).scheduledAt), Date.parse(change.startsAt));
  await load(`/leads/${lead}`, "document.body.textContent.includes('The client, through the booking link')"); await evaluate("document.querySelector('#lead-viewings').scrollIntoView()"); await pause(300); await screenshot("booking-lead");
  await asClient(seen("Your viewing is confirmed")); await clickText("Cancel my viewing", "button"); await clickText("Cancel the viewing", "button"); await waitFor(seen("This viewing is cancelled"), "the cancelled viewing");
  const {leadPropertyViewing: cancelled} = (await dc.executeGraphql("query ($o: UUID!, $id: UUID!) { leadPropertyViewing(key: {organizationId: $o, id: $id}) {status} }", {variables: {o: org, id: booked.id}})).data; assert.equal(cancelled.status, "CANCELLED");
  await signIn("agent-a"); assert.equal((await send(bookingsPath, wanted)).status, 200); assert.equal((await act({action: "withdraw"})).status, 404);
  await asClient(seen("This link is not valid")); await screenshot("booking-client-invalid");
  pass("A change keeps the old time until it is confirmed, the client can cancel, and a replaced link stops working");

  // ------------------------------------------------------------ the reminder
  await dc.executeGraphql("mutation ($o: UUID!, $id: UUID!, $at: Timestamp!) { leadPropertyViewing_update(key: {organizationId: $o, id: $id}, data: {scheduledAt: $at}) }", {variables: {o: org, id: first.id, at: new Date(Date.now() + 30 * 60_000).toISOString()}});
  for (let index = 0; index < 2; index++) { const response = await fetch(origin + "/api/internal/automations/tick", {method: "POST", headers: {Authorization: `Bearer ${workerSecret}`}}), body = await response.json(); assert.deepEqual([response.status, body.data.viewingReminders], [200, {sent: index ? 0 : 1, failed: 0}], serverLog.slice(-1500)); }
  const {inAppNotifications: notices} = (await dc.executeGraphql("query ($o: UUID!) { inAppNotifications(where: {organizationId: {eq: $o}, type: {eq: VIEWING}, title: {startsWith: \"Viewing at\"}}) {recipientMembershipId title body} }", {variables: {o: org}})).data;
  assert.equal(notices.length, 1); assert.equal(notices[0].recipientMembershipId.replaceAll("-", ""), agent.replaceAll("-", "")); assert.match(notices[0].title, /^Viewing at \d+:\d\d [AP]M$/); assert.equal(notices[0].body, "Sara Example · MARINA-1204, Dubai Marina");
  pass("The agent is reminded once, an hour before the viewing");

  // ------------------------------------------------------------ phone
  await signIn("agent-a");
  await load(`/calendar?view=week&date=${tuesday}`, "document.querySelector('[data-testid=calendar-list]')?.innerText.includes('Dentist secret')", phone);
  assert.ok(await evaluate("document.documentElement.scrollWidth <= innerWidth + 1"), "no sideways scrolling on a phone"); await screenshot("calendar-phone");
  await evaluate(`[...document.querySelectorAll('[data-testid=calendar-list] nav a')][2].click()`); await waitFor("document.querySelector('[data-testid=calendar-list]').innerText.includes('Send the floor plan')", "another day");
  await load(`/calendar?view=week&date=${tuesday}`, "document.querySelector('[data-testid=calendar-list]')?.innerText.includes('Dentist secret')", phone);
  await clickText("9:00 AM to 11:00 AM", "[data-testid=calendar-list] li button"); await waitFor("!!document.querySelector('[role=dialog]')", "the busy time"); await dialogButton("Remove");
  await waitFor(closed + " && !document.querySelector('[data-testid=calendar-list]').innerText.includes('Dentist secret')", "the removed busy time");
  pass("On a phone the calendar is a day list, and busy time can be removed");

  assert.deepEqual(exceptions.filter(message => !/ResizeObserver/.test(message)), [], "no uncaught browser exceptions");
  console.log(`\n${checks} calendar end-to-end checks passed.`);
} catch (error) { failure = error; await screenshot("calendar-failure").catch(() => {}); } finally {
  try { socket?.close(); } catch { /* closed */ }
  stop(browser); stop(server);
  await deleteApp(authApp).catch(() => {}); for (const sqlApp of sqlApps) await deleteApp(sqlApp).catch(() => {});
}
if (failure) { console.error(failure); console.error(`--- Next.js server log (tail) ---
${serverLog.slice(-6000)}`); process.exit(1); }
process.exit(0);
