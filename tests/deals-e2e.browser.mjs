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

// Phase 9 against the real app: a deal from an offer to a sale (D1) and its commission (D2), as the agent and as the owner. Run through
// `npm run test:deals:e2e`. Synthetic people on isolated emulators.
const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const workspace = process.env.ESTATEOS_E2E_WORKSPACE, executable = process.env.ESTATEOS_TEST_BROWSER, authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST;
if (!workspace || !executable || !authHost?.startsWith("127.0.0.1:") || process.env.GCLOUD_PROJECT !== "demo-estateos-test") throw new Error("Run npm run test:deals:e2e; this script needs the isolated emulators it starts.");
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

const {apps: sqlApps, dc} = localDataConnect();
const seed = readFileSync(join(root, "dataconnect", "seed_data.gql"), "utf8");
for (const operationName of ["ResetEstateOSIntegrations", "ResetEstateOSWebsites", "ResetEstateOS", "SeedEstateOS"]) await dc.executeGraphql(seed, {operationName});
const authApp = initializeApp({projectId: "demo-estateos-test"}, "deals-e2e-auth");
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
    RATE_LIMIT_BACKEND: "sql-connect", AUTOMATION_WORKER_SECRET: workerSecret,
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

  const org = f.orgA, uuid = value => String(value).replaceAll("-", "").toLowerCase();
  const send = (path, body = {}, method = "POST", organization = org) => api(path, {method, headers: {"X-EstateOS-Organization": organization}, body: JSON.stringify(body)});
  const fill = (selector, value) => evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});if(!e)throw Error('Missing '+${JSON.stringify(selector)});const type=e.tagName==='SELECT'?HTMLSelectElement:e.tagName==='TEXTAREA'?HTMLTextAreaElement:HTMLInputElement;Object.getOwnPropertyDescriptor(type.prototype,'value').set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event(e.tagName==='SELECT'?'change':'input',{bubbles:true}));})()`);
  /** Fills the field with this label, as a person finds it. */
  const field = async (label, value) => { const id = await evaluate(`[...document.querySelectorAll('label')].find(l=>l.textContent.trim().startsWith(${JSON.stringify(label)}))?.htmlFor`); assert.ok(id, `field ${label}`); await fill(`[id=${JSON.stringify(id)}]`, value); };
  const seen = value => `document.body.innerText.includes(${JSON.stringify(value)})`;
  const phone = {width: 390, height: 844, mobile: true};
  const fits = async label => assert.ok(await evaluate("document.documentElement.scrollWidth <= innerWidth + 1"), `${label}: no sideways scrolling on a phone`);
  const row = async (query, id) => (await dc.executeGraphql(query, {variables: {o: org, id}})).data;
  const leadStatus = async id => (await row("query ($o: UUID!, $id: UUID!) { lead(key: {organizationId: $o, id: $id}) {status} }", id)).lead.status;
  const unit = async id => { const {property} = await row("query ($o: UUID!, $id: UUID!) { property(key: {organizationId: $o, id: $id}) {inventoryStatus propertyListings_on_property {listingStatus}} }", id); return [property.inventoryStatus, ...property.propertyListings_on_property.map(item => item.listingStatus)]; };
  const dialogButton = label => clickText(label, "[role=dialog] button");
  const closed = "!document.querySelector('[role=dialog]')";

  const leads = {main: randomUUID(), rent: randomUUID()}, unitId = randomUUID(), listingId = randomUUID(), people = {createdByUid: "owner-a", updatedByUid: "owner-a"};
  await dc.executeGraphql("mutation ($data: [Lead_Data!]!) { lead_insertMany(data: $data) }", {variables: {data: [
    {organizationId: org, id: leads.main, fullName: "Sara Example", status: "QUALIFIED", assignedMembershipId: f.memberAgentA, phone: "+971500000001", ...people},
    {organizationId: org, id: leads.rent, fullName: "Omar Example", status: "CONTACTED", transactionType: "RENT", assignedMembershipId: f.memberAgentA, ...people},
  ]}});
  await dc.executeGraphql("mutation ($data: Property_Data!) { property_insert(data: $data) }", {variables: {data: {organizationId: org, id: unitId, propertyReference: "MARINA-1204", unitNumber: "1204", community: "Dubai Marina", propertyType: "APARTMENT", inventoryStatus: "AVAILABLE", referencePriceMinor: "200000000", assignedMembershipId: f.memberAgentA, ...people}}});
  await dc.executeGraphql("mutation ($data: PropertyListing_Data!) { propertyListing_insert(data: $data) }", {variables: {data: {organizationId: org, id: listingId, propertyId: unitId, listingReference: "L-1204", listingPurpose: "SALE", marketType: "SECONDARY", title: "Marina apartment", askingPriceMinor: "200000000", listingStatus: "ACTIVE", ...people}}});

  // ------------------------------------------------------------ creating
  await load("/api/auth/csrf");
  assert.equal((await api("/api/deals/properties")).status, 401);
  await signIn("agent-a");
  await load("/deals", seen("Open a lead"));
  await screenshot("deals-empty");
  await load(`/leads/${leads.main}`, "!!document.querySelector('[data-testid=lead-deals]')");
  await clickText("Create deal");
  await waitFor("!!document.querySelector('[role=dialog] form')", "the form");
  await dialogButton("Create deal");
  await waitFor(seen("Choose a property, or type it in."), "field errors");
  await field("Property", "MARINA");
  await waitFor("!!document.querySelector('[role=dialog] ul[aria-label=\"Matching properties\"] button')", "matching properties");
  await screenshot("deal-create");
  await clickText("MARINA-1204", "[role=dialog] ul button");
  await waitFor(seen("MARINA-1204 · Unit 1204"), "the chosen property");
  await field("Deposit", "200,000");
  await field("Expected completion", "2027-02-15");
  await field("Notes", "Mortgage approved in principle.");
  await dialogButton("Create deal");
  await waitFor("location.pathname.startsWith('/deals/') && !!document.querySelector('ol[aria-label=Stages]') && document.querySelector('h1')?.textContent.includes('Sara Example')", "the new deal");
  const dealId = await evaluate("location.pathname.split('/').pop()");
  assert.deepEqual([await leadStatus(leads.main), await unit(unitId)], ["NEGOTIATION", ["AVAILABLE", "ACTIVE"]]);
  assert.ok(await evaluate(`${seen("AED 2,000,000")} && ${seen("AED 200,000")} && ${seen("15 Feb 2027")}`), "the price comes from the property");
  pass("An agent creates a deal from a lead with a property from inventory; the lead moves to Negotiation and nothing is reserved yet");

  // ------------------------------------------------------------ moving
  await clickText("Form F signed", "ol[aria-label=Stages] button");
  await waitFor(seen("Reserved, held by this deal."), "the reservation");
  assert.deepEqual(await unit(unitId), ["RESERVED", "UNDER_OFFER"]);
  await waitFor(seen("The property is now Reserved."), "the history");
  await clickText("Add person");
  await field("Name", "Mira Seller"); await field("Phone", "+971500000002");
  await evaluate("[...document.querySelectorAll('form button[type=submit]')].find(b=>b.textContent.includes('Add person')).click()");
  await waitFor(seen("Seller · +971500000002"), "the seller");
  await screenshot("deal-page");
  await load(`/deals/${dealId}`, seen("Mira Seller"), phone); await fits("deal page"); await screenshot("deal-page-phone");
  pass("Leaving Offer reserves the unit and puts its listing under offer; people and history show on the deal, also on a phone");

  // ------------------------------------------------------------ board
  await load("/deals?type=READY_SALE", `!!document.querySelector('[data-stage=FORM_F_SIGNED] [data-deal-id="${dealId}"]')`);
  const drag = to => evaluate(`(()=>{const card=document.querySelector('[data-deal-id="${dealId}"]'),column=document.querySelector('[data-stage=${to}]'),data=new DataTransfer();const fire=(e,t)=>e.dispatchEvent(new DragEvent(t,{bubbles:true,cancelable:true,dataTransfer:data}));fire(card,'dragstart');window.__drop=()=>{fire(column,'dragover');fire(column,'drop');};})()`).then(() => pause(150)).then(() => evaluate("window.__drop()"));
  await drag("NOC_RECEIVED");
  await waitFor(seen("Sara Example moved to NOC received."), "the board move");
  await screenshot("deals-board");
  await pause(1500);
  await drag("TRANSFERRED");
  await waitFor(seen("Ask for approval?"), "approval instead of winning");
  await dialogButton("Ask for approval");
  await waitFor(`${closed} && ${seen("Waiting for approval")}`, "the request");
  await load("/deals?type=READY_SALE", seen("Waiting for approval"), phone); await fits("board"); await screenshot("deals-board-phone");
  const version = async () => (await row("query ($o: UUID!, $id: UUID!) { deal(key: {organizationId: $o, id: $id}) {revision status stage} }", dealId)).deal;
  assert.equal((await send(`/api/deals/${dealId}/move`, {action: "WIN", revision: (await version()).revision})).status, 403);
  assert.equal((await send(`/api/deals/${dealId}/move`, {action: "STAGE", stage: "OFFER", revision: 1})).status, 409, "an old view cannot change the deal");
  assert.equal((await send(`/api/deals/${dealId}/agent`, {revision: (await version()).revision, membershipId: f.memberOwnerA}, "PATCH")).status, 403);
  assert.equal((await send(`/api/deals/${dealId}/notes`, {note: "x"}, "POST", f.orgB)).status, 409, "the company of the page must match");
  assert.equal((await version()).status, "OPEN");
  pass("Dragging a card moves the deal; dropping it on the last stage asks for approval, because an agent cannot win a deal");

  // ------------------------------------------------------------ others
  await signIn("manager-a");
  await load(`/deals/${dealId}`, seen("This deal is not available"));
  assert.equal((await send(`/api/deals/${dealId}/notes`, {note: "x"})).status, 404);
  await signIn("owner-b");
  await load(`/deals/${dealId}`, seen("This deal is not available"));
  assert.equal((await send(`/api/deals/${dealId}/notes`, {note: "x"}, "POST", f.orgB)).status, 404);
  assert.ok(!await evaluate(seen("Sara Example")));
  pass("A colleague without the deal and another company cannot open or change it");

  // ------------------------------------------------------------ approving, winning, reopening
  await signIn("owner-a");
  const bell = await api("/api/lead-distribution/notifications?limit=10");
  assert.ok(bell.body.data.notifications.some(item => item.type === "DEAL" && uuid(item.dealId) === uuid(dealId)), "the owner is told");
  await load(`/deals/${dealId}`, seen("asked for this deal to be marked won"));
  await clickText("Decline"); await waitFor(seen("Decline this request?"), "the decline dialog");
  await field("What is missing?", "Upload the NOC first."); await dialogButton("Decline");
  await waitFor(`${closed} && ${seen("Approval declined")} && ${seen("Upload the NOC first.")}`, "the answer in the history");
  await clickText("Mark won"); await waitFor(seen("Mark this deal won?"), "the win dialog"); await screenshot("deal-win");
  await dialogButton("Mark won");
  await waitFor(`${closed} && ${seen("Reopen deal")}`, "the won deal");
  assert.deepEqual([await leadStatus(leads.main), await unit(unitId), (await version()).stage], ["WON", ["SOLD", "SOLD"], "TRANSFERRED"]);
  await screenshot("deal-won");
  await clickText("Reopen deal"); await waitFor(seen("Reopen this deal?"), "the reopen dialog"); await dialogButton("Reopen");
  await waitFor(`${closed} && ${seen("Fell through")}`, "the open deal");
  assert.deepEqual([await leadStatus(leads.main), await unit(unitId), (await version()).stage], ["NEGOTIATION", ["RESERVED", "UNDER_OFFER"], "NOC_RECEIVED"]);
  await clickText("Fell through"); await waitFor(seen("The deal fell through?"), "the dialog"); await fill("[role=dialog] select", "FINANCE_REFUSED"); await screenshot("deal-lose"); await dialogButton("Close deal");
  await waitFor(`${closed} && ${seen("Fell through at NOC received: mortgage or finance refused.")}`, "the closed deal");
  assert.deepEqual([await leadStatus(leads.main), await unit(unitId)], ["NEGOTIATION", ["AVAILABLE", "ACTIVE"]]);
  pass("The owner declines, wins, reopens and closes the deal; the lead, unit and listing follow each step");

  // ------------------------------------------------------------ a rental typed in, the list, and links from other pages
  const rental = await send("/api/deals", {leadId: leads.rent, type: "RENTAL", propertyText: "JLT Cluster D, 1507", price: "120,000", responsibleMembershipId: f.memberAgentA});
  assert.equal(rental.status, 201, JSON.stringify(rental.body));
  assert.equal((await send("/api/deals", {leadId: leads.rent, type: "RENTAL", propertyText: "", price: "0"})).status, 400);
  assert.equal((await send("/api/deals", {leadId: f.leadB, type: "RENTAL", propertyText: "Flat", price: "1000"})).status, 404, "another company's lead");
  await load("/deals?view=list", `${seen("Omar Example")} && ${seen("Sara Example")}`); await screenshot("deals-list");
  await load("/deals?view=list&status=LOST", seen("Sara Example")); assert.ok(!await evaluate(seen("Omar Example")), "filtered by status");
  await load("/deals?view=list&q=JLT", seen("Omar Example")); assert.ok(!await evaluate(seen("Sara Example")), "filtered by words");
  await load("/deals?type=RENTAL", "document.querySelector('[data-stage=OFFER]')?.innerText.includes('Omar Example')");
  assert.equal(await evaluate("document.querySelectorAll('[data-stage]').length"), 3, "a rental has three stages");
  await load(`/leads/${leads.main}`, "document.querySelector('[data-testid=lead-deals]')?.innerText.includes('MARINA-1204')");
  await evaluate("document.querySelector('[data-testid=lead-deals]').scrollIntoView({block:'center'})"); await pause(300); await screenshot("deal-on-lead");
  await waitFor(seen("Deal fell through"), "the deal in the lead's activity");
  await load(`/properties/${unitId}`, "document.querySelector('[data-testid=property-deals]')?.innerText.includes('Sara Example')"); await screenshot("deal-on-property");
  await load("/workspace/deals", "location.pathname === '/deals'");
  pass("Rentals work with a typed-in property; the list filters; leads and properties show their deals");

  // ------------------------------------------------------------ commission (D2)
  const openDialog = async (label, title) => { await clickText(label); await waitFor(`!!document.querySelector('[role=dialog]') && ${seen(title)}`, title); };
  const card = "[...document.querySelectorAll('h2,[role=heading]')].find(h=>h.textContent==='Commission'||h.textContent==='Your commission')?.closest('[data-slot=card]')";
  const inCard = text => `!!${card}?.innerText.includes(${JSON.stringify(text)})`;
  await load("/settings/commission", seen("Usual shares")); await screenshot("commission-settings");
  assert.equal((await send("/api/commission/agents", {membershipId: f.memberAgentA, percent: "40"})).status, 200);
  assert.equal((await send("/api/commission/agents", {membershipId: f.memberAgentA, percent: "140"})).status, 400);
  const sale = (await send("/api/deals", {leadId: leads.main, type: "READY_SALE", propertyText: "JVC Tower 3, 902", price: "2,000,000", responsibleMembershipId: f.memberAgentA})).body.data.id, feePath = `/api/deals/${sale}/fees`;
  await load(`/deals/${sale}`, inCard("No fee yet."));
  await openDialog("Add fee", "Paid by");
  await dialogButton("Add fee"); await waitFor(seen("Enter the fee as a percentage above 0"), "the fee's field errors");
  assert.equal(await evaluate("document.querySelector('[role=dialog] input[aria-label=\"Share of agent 1 in percent\"]').value"), "40", "the agent's usual share is filled in");
  await field("Percentage", "2"); await field("Partner broker", "Partner Realty"); await field("Partner's share", "25");
  await clickText("Add agent", "[role=dialog] button"); await waitFor("!!document.querySelector('[role=dialog] select[aria-label=\"Agent 2\"]')", "a second agent");
  await fill("[role=dialog] select[aria-label='Agent 2']", f.memberManagerA); await fill("[role=dialog] input[aria-label='Share of agent 2 in percent']", "10");
  await waitFor(`${seen("AED 12,000")} && ${seen("AED 3,000")} && ${seen("AED 15,000")} && ${seen("Plus AED 2,000 VAT (5%)")}`, "the split while typing");
  await screenshot("commission-fee-form"); await dialogButton("Add fee");
  await waitFor(`${closed} && ${inCard("Buyer pays AED 40,000")} && ${inCard("Expected")}`, "the saved fee");
  await openDialog("Mark invoiced", "Mark this fee as invoiced?"); await field("Invoice number", "INV-7"); await dialogButton("Save"); await waitFor(`${closed} && ${inCard("Invoice INV-7")}`, "the invoice");
  await openDialog("Mark received", "Mark this fee as received?"); await dialogButton("Save"); await waitFor(`${closed} && ${inCard("Received")} && ${inCard("Mark paid")}`, "the received fee");
  const order = await evaluate(`${card}.innerText`); assert.ok(order.indexOf("(40%)") < order.indexOf("(10%)"), "the largest share comes first");
  await evaluate("document.querySelector('button[aria-label=\"Mark Local agent-a as paid\"]').click()"); await waitFor(seen("EstateOS does not move money"), "the payment dialog"); await dialogButton("Save"); await waitFor(`${closed} && ${inCard("Paid")} && ${inCard("Changes (4)")}`, "the paid share");
  await evaluate(`(${card}).querySelector('details').open = true`); await evaluate(`${card}.scrollIntoView()`); await pause(300); await screenshot("commission-card");
  assert.ok(await evaluate(`${inCard("marked paid")} && ${inCard("Fee from the buyer added: AED 40,000")}`), "the owner's record of changes");
  const stored = (await dc.executeGraphql("query ($d: UUID!) { dealFees(where: {dealId: {eq: $d}}) {id revision amountMinor dealShares_on_fee {id membershipId status}} }", {variables: {d: sale}})).data.dealFees[0];
  assert.equal(String(stored.amountMinor), "4000000");
  // The database gives IDs without dashes; the app always sends them with dashes.
  const dashed = value => uuid(value).replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
  stored.id = dashed(stored.id); for (const share of stored.dealShares_on_fee) share.id = dashed(share.id);
  assert.equal((await send(`${feePath}/${stored.id}/status`, {revision: stored.revision, status: "INVOICED", reason: "Mistake"})).status, 409, "a paid share holds the fee still");
  assert.equal((await send(`${feePath}/${stored.id}/remove`, {revision: stored.revision})).status, 409);
  assert.equal((await send(feePath, {payer: "SELLER", basis: "AMOUNT", value: "5,000", shares: [{membershipId: f.memberAgentA, percent: "80"}, {membershipId: f.memberManagerA, percent: "30"}]})).status, 400, "shares over 100%");
  assert.equal((await send(feePath, {payer: "SELLER", basis: "AMOUNT", value: "5,000", amountMinor: 1, shares: []})).status, 400, "the browser cannot send a result");
  await load(`/deals/${sale}`, inCard("Buyer pays"), phone); await fits("commission card"); await evaluate(`${card}.scrollIntoView()`); await screenshot("commission-card-phone");
  await load("/finance", `${seen("Due to agents")} && ${seen("Partner")} && ${seen("Sara Example")}`); await screenshot("finance");
  await load("/finance", seen("Sara Example"), phone); await fits("Finance"); await screenshot("finance-phone");
  await load("/finance?status=EXPECTED", seen("Nothing matches"));
  const file = (await api("/api/finance/export")).body;
  assert.match(file, /^\uFEFF?"?Deal"?,/); assert.match(file, /Partner Realty/); assert.match(file, /42000/); assert.match(file, /INV-7/);
  await load("/workspace/finance", "location.pathname === '/finance'");
  pass("An owner records a fee, its invoice, its payment and an agent's payout; Finance and the export show it all");

  await signIn("agent-a");
  /** Everything of the owner's that must not reach an agent, in the page itself or in the data sent with it. */
  const secret = /Partner Realty|INV-7|\b(4000000|1000000|300000|1500000|200000|42000|40000|15000)\b|40,000|15,000|AED 3,000|Agency keeps/;
  await load(`/deals/${sale}`, inCard("AED 12,000")); assert.ok(await evaluate(inCard("Paid"))); await screenshot("commission-agent");
  await load("/finance", `${seen("AED 12,000")} && !${seen("Due to agents")}`); await screenshot("finance-agent");
  for (const path of [`/deals/${sale}`, "/finance", `/finance?agent=${f.memberManagerA}`, "/api/finance/export"]) { const page = await api(path); assert.equal(page.status, 200); assert.doesNotMatch(page.body, secret, path); }
  const deny = [[feePath, {payer: "BUYER", basis: "PERCENT", value: "2", shares: []}], [`${feePath}/${stored.id}/remove`, {revision: stored.revision}], [`${feePath}/${stored.id}/status`, {revision: stored.revision, status: "EXPECTED", reason: "x"}], [`${feePath}/${stored.id}/shares/${stored.dealShares_on_fee[0].id}`, {revision: stored.revision, status: "PAID"}], ["/api/commission/settings", {vatRegistered: false}], ["/api/commission/agents", {membershipId: f.memberAgentA, percent: "90"}]];
  for (const [path, body] of deny) assert.equal((await send(path, body)).status, 403, path);
  await load("/settings/commission"); await pause(1500); assert.ok(!await evaluate(seen("Usual shares")), "commission settings are for owners and administrators");
  pass("An agent sees their own share and its status; totals and a colleague's share are not in the page, the data or the export");

  await signIn("manager-a");
  await load(`/deals/${sale}`, inCard("AED 3,000")); assert.ok(await evaluate(inCard("Due")));
  assert.ok(!await evaluate(`${seen("Edit terms")} || ${seen("Mark won")} || ${seen("Ask for approval")} || ${seen("Fell through")} || ${seen("Add person")} || !!document.querySelector('ol[aria-label=Stages] button:not(:disabled)')`), "a deal shared through commission is read only"); await screenshot("commission-colleague");
  assert.equal((await send(`/api/deals/${sale}/notes`, {note: "x"})).status, 403);
  await signIn("owner-b");
  assert.equal((await send(feePath, {payer: "BUYER", basis: "PERCENT", value: "2", shares: []}, "POST", f.orgB)).status, 404);
  assert.equal((await send(`${feePath}/${stored.id}/remove`, {revision: stored.revision}, "POST", f.orgB)).status, 404);
  assert.doesNotMatch((await api("/api/finance/export")).body, /Sara Example/);
  pass("A colleague with a share can read the deal but not change it, and another company reaches nothing");

  assert.deepEqual(exceptions.filter(message => !/ResizeObserver/.test(message)), [], "no uncaught browser exceptions");
  console.log(`\n${checks} deal end-to-end checks passed.`);
} catch (error) { failure = error; await screenshot("deals-failure").catch(() => {}); } finally {
  try { socket?.close(); } catch { /* closed */ }
  stop(browser); stop(server);
  await deleteApp(authApp).catch(() => {}); for (const sqlApp of sqlApps) await deleteApp(sqlApp).catch(() => {});
}
if (failure) { console.error(failure); console.error(`--- Next.js server log (tail) ---
${serverLog.slice(-6000)}`); process.exit(1); }
process.exit(0);
