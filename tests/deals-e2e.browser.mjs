import assert from "node:assert/strict";
import {createServer as createHttpServer} from "node:http";
import { execFileSync, spawn } from "node:child_process";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { deleteApp, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getStorage } from "firebase-admin/storage";
import { localDataConnect } from "../scripts/sql-connect-local.mjs";
import { fixture as f } from "./fixtures/sql-connect-fixtures.mjs";

// Phase 9 against the real app: a deal from an offer to a sale (D1), its commission (D2), its documents (D3) the figures (D4.1) and connections (D4.2), as the agent and as the owner. Run through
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

const BUCKET = "demo-estateos-test.appspot.com";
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

/** Stands in for Anthropic's Messages API: a question "TOOL <name> <json>" makes it use that tool, and then it answers "Done." Keeps what it was sent. */
const asked = [];
const model = createHttpServer((request, response) => {
  let body = "";
  request.on("data", chunk => { body += chunk; });
  request.on("end", () => {
    if (request.method !== "POST" || !request.url.startsWith("/v1/messages") || !body) { response.writeHead(404, {"Content-Type": "application/json"}).end("{}"); return; }
    const sent = JSON.parse(body), last = sent.messages.at(-1).content, results = Array.isArray(last) ? last.filter(block => block.type === "tool_result") : [];
    if (results.length) asked.push(JSON.stringify(results.map(block => block.content)));
    const text = Array.isArray(last) ? last.map(block => block.text ?? "").join("") : last, [, name, input] = /TOOL (\w+) (\{.*\})/.exec(text) ?? [], use = name && !results.length;
    const send = (type, data) => response.write(`event: ${type}\ndata: ${JSON.stringify({type, ...data})}\n\n`);
    response.writeHead(200, {"Content-Type": "text/event-stream"});
    send("message_start", {message: {id: "msg_1", type: "message", role: "assistant", model: sent.model, content: [], stop_reason: null, stop_sequence: null, usage: {input_tokens: 1, output_tokens: 1}}});
    send("content_block_start", {index: 0, content_block: use ? {type: "tool_use", id: "toolu_1", name, input: {}} : {type: "text", text: ""}});
    send("content_block_delta", {index: 0, delta: use ? {type: "input_json_delta", partial_json: input} : {type: "text_delta", text: "Done."}});
    send("content_block_stop", {index: 0});
    send("message_delta", {delta: {stop_reason: use ? "tool_use" : "end_turn", stop_sequence: null}, usage: {output_tokens: 1}});
    send("message_stop", {}); response.end();
  });
});
await new Promise(done => model.listen(0, "127.0.0.1", done));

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
    RATE_LIMIT_BACKEND: "sql-connect", FIREBASE_STORAGE_BUCKET: BUCKET, AUTOMATION_WORKER_SECRET: workerSecret,
    ESTATEOS_AI_ENABLED: "true", ANTHROPIC_API_KEY: `sk-ant-api03-e2e-invalid-${"x".repeat(40)}`, ANTHROPIC_BASE_URL: `http://127.0.0.1:${model.address().port}`, AI_REQUESTS_PER_MINUTE_PER_MEMBER: "20",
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
  await waitFor(seen("Missing for Form F signed: Buyer's ID, Seller's ID, Form A, Form B, Title deed, Form F, Deposit receipt or cheque copy."), "the missing documents");
  assert.deepEqual(await unit(unitId), ["AVAILABLE", "ACTIVE"], "nothing moves before the person decides");
  await screenshot("documents-missing"); await dialogButton("Move anyway");
  await waitFor(`${closed} && ${seen("Reserved, held by this deal.")}`, "the reservation");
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
  await waitFor(seen("Some documents are missing"), "the warning on the board"); await dialogButton("Move anyway");
  await waitFor(seen("Sara Example moved to NOC received."), "the board move");
  await screenshot("deals-board");
  await pause(1500);
  await drag("TRANSFERRED");
  await waitFor(seen("Ask for approval?"), "approval instead of winning");
  await dialogButton("Ask for approval"); await waitFor(seen("Missing for Transferred:"), "the warning before asking"); await dialogButton("Ask for approval anyway");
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
  await dialogButton("Mark won"); await waitFor(seen("Missing for Transferred:"), "the warning before winning"); await screenshot("deal-win-missing"); await dialogButton("Mark won anyway");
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

  // ------------------------------------------------------------ documents (D3)
  await signIn("agent-a");
  const papers = "document.querySelector('[data-testid=deal-documents]')", inPapers = text => `!!${papers}?.innerText.includes(${JSON.stringify(text)})`, state = item => `document.querySelector('[data-document=${item}]')?.dataset.state`;
  const pdf = `%PDF-1.4 synthetic ${randomUUID()}`, png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
  /** Presses the button with this accessible name. */
  const press = label => evaluate(`(()=>{const e=[...document.querySelectorAll('button')].find(e=>e.getAttribute('aria-label')===${JSON.stringify(label)}&&!e.disabled);if(!e)throw Error('Missing button: '+${JSON.stringify(label)});e.click();})()`);
  /** Chooses a file the way a person does: the button of the item, then the picker. */
  const pick = async (label, name, type, body, base64 = false) => {
    await press("Upload " + label);
    await evaluate(`(()=>{const raw=${base64 ? `Uint8Array.from(atob(${JSON.stringify(body)}),c=>c.charCodeAt(0))` : JSON.stringify(body)};const data=new DataTransfer();data.items.add(new File([raw],${JSON.stringify(name)},{type:${JSON.stringify(type)}}));const input=document.querySelector('[data-testid=document-picker]');input.files=data.files;input.dispatchEvent(new Event('change',{bubbles:true}));})()`);
  };
  /** A request straight to the upload address, for what the screen would never send. */
  const post = (deal, {item = "FORM_B", type = "application/pdf", name = "file.pdf", label = "", body = pdf, organization = org, csrf = true} = {}) => evaluate(`(async()=>{const c=await (await fetch('/api/auth/csrf')).json();
    const headers={'Content-Type':${JSON.stringify(type)},'X-EstateOS-Organization':${JSON.stringify(organization)},'X-File-Name':encodeURIComponent(${JSON.stringify(name)}),'X-Document-Item':${JSON.stringify(item)},'X-Document-Label':encodeURIComponent(${JSON.stringify(label)}),'X-Document-Identity':''};
    if(${csrf})headers['X-CSRF-Token']=c.csrfToken;
    const r=await fetch('/api/deals/${deal}/documents',{method:'POST',headers,body:${JSON.stringify(body)}});return r.status})()`, 120000);
  const stock = async () => (await dc.executeGraphql("query ($d: UUID!) { dealDocuments(where: {dealId: {eq: $d}}, orderBy: [{createdAt: ASC}]) {id item fileName status identity storagePath deleteReason} }", {variables: {d: sale}})).data.dealDocuments.map(item => ({...item, id: dashed(item.id)}));
  const opened = async () => (await dc.executeGraphql("query ($d: UUID!) { auditLogs(where: {targetId: {eq: $d}, action: {eq: DEAL_DOCUMENT_OPENED}}, orderBy: [{createdAt: ASC}]) {actorUid metadata} }", {variables: {d: sale}})).data.auditLogs;
  const stored3 = path => getStorage(authApp).bucket(BUCKET).file(path).exists().then(([exists]) => exists);
  const download = path => evaluate(`(async()=>{const r=await fetch(${JSON.stringify(path)});return {status:r.status,body:await r.text(),disposition:r.headers.get('content-disposition'),cache:r.headers.get('cache-control'),type:r.headers.get('content-type')}})()`);

  await load(`/deals/${sale}`, inPapers("0 of 9 received"));
  await pick("Buyer's ID", "passport copy é.pdf", "application/pdf", pdf);
  await waitFor(`${state("BUYER_ID")} === 'RECEIVED' && ${inPapers("1 of 9 received")} && ${inPapers("ID, openings recorded")}`, "the buyer's ID");
  await pick("Form A", "form-a.png", "image/png", png, true); await waitFor(`${state("FORM_A")} === 'RECEIVED'`, "a photo");
  await pick("Form B", "form-b.pdf", "application/pdf", "MZ this is a program"); await waitFor(inPapers("The file's contents do not match its type."), "the refusal of a disguised file");
  await pick("Form B", "form-b.txt", "text/plain", "hello"); await waitFor(inPapers("Choose a PDF, JPEG, PNG or WebP file."), "the refusal of another type");
  await press("Developer NOC is not needed"); await waitFor(seen("Developer NOC not needed?"), "the reason dialog");
  await field("Reason", "The developer does not issue one"); await dialogButton("Not needed");
  await waitFor(`${closed} && ${state("NOC")} === 'NOT_NEEDED' && ${inPapers("Not needed: The developer does not issue one")} && ${inPapers("2 of 8 received")}`, "the item marked not needed");
  await clickText("Add other"); await waitFor(seen("Add another document"), "the other document dialog"); await field("What is it?", "Power of attorney");
  await evaluate(`(()=>{const data=new DataTransfer();data.items.add(new File([${JSON.stringify(pdf)}],'poa.pdf',{type:'application/pdf'}));document.querySelector('[role=dialog] input[type=file]').files=data.files;})()`);
  await screenshot("documents-other"); await dialogButton("Add document"); await waitFor(`${closed} && ${inPapers("Power of attorney")}`, "the other document");
  await evaluate(`${papers}.scrollIntoView()`); await pause(300); await screenshot("documents-card");
  const historyText = await evaluate("document.querySelector('ol[aria-label=\"Deal history\"]').innerText");
  assert.match(historyText, /Document added[\s\S]{0,40}Buyer's ID\./); assert.doesNotMatch(historyText, /passport|poa\.pdf|form-a/, "the history names the paper, never the file");
  let files = await stock();
  assert.deepEqual(files.map(item => [item.item, item.status, item.identity]), [["BUYER_ID", "ACTIVE", true], ["FORM_A", "ACTIVE", false], ["OTHER", "ACTIVE", false]], "a refused file leaves nothing behind");
  const passport = files[0], contentOf = item => `/api/deals/${sale}/documents/${item.id}/content`;
  assert.ok(files.every(item => item.storagePath.startsWith(`organizations/${org}/deals/${sale}/`))); assert.equal(await stored3(passport.storagePath), true);
  assert.doesNotMatch((await api(`/deals/${sale}`)).body, /organizations\/[0-9a-f-]+\/deals/, "where a file is stored never reaches the browser");
  assert.equal((await opened()).length, 0, "looking at the deal opens no document");
  const got = await download(contentOf(passport));
  assert.deepEqual([got.status, got.body, got.cache, got.type], [200, pdf, "private, no-store", "application/pdf"]); assert.match(got.disposition, /^attachment; filename\*=UTF-8''passport%20copy%20%C3%A9\.pdf$/);
  const photo = await download(contentOf(files[1])); assert.equal(photo.status, 200); assert.match(photo.disposition, /^inline/);
  assert.deepEqual((await opened()).map(item => [item.actorUid, uuid(item.metadata.documentId), item.metadata.item]), [["agent-a", uuid(passport.id), "BUYER_ID"]], "opening the ID is recorded, opening a form is not");
  pass("An agent answers the checklist with a PDF and a photo; a disguised file is refused, files download privately, and opening an ID is recorded");

  const wrong = [[{type: "text/html", name: "a.html"}, 415], [{item: "EJARI"}, 400], [{item: "OTHER"}, 400], [{item: "NOTHING"}, 400], [{csrf: false}, 403], [{organization: f.orgB}, 409], [{name: ""}, 400]];
  for (const [options, status] of wrong) assert.equal(await post(sale, options), status, JSON.stringify(options));
  assert.equal(await post(randomUUID()), 404);
  assert.equal((await stock()).length, 3, "refused uploads leave no record");
  await evaluate(`(()=>{const data=new DataTransfer();data.items.add(new File([new Uint8Array(20*1024*1024+1)],'huge.pdf',{type:'application/pdf'}));document.querySelector('button[aria-label="Upload Form B"]').click();const input=document.querySelector('[data-testid=document-picker]');input.files=data.files;input.dispatchEvent(new Event('change',{bubbles:true}));})()`);
  await waitFor(inPapers("Files must be 20 MB or smaller."), "the refusal of a file over 20 MB");
  // Almost 20 MB must arrive whole: a framework limit that cut it short would answer 201 all the same.
  const large = await evaluate(`(async()=>{const bytes=new Uint8Array(20*1024*1024-1000);for(let i=0;i<bytes.length;i++)bytes[i]=(i*31+(i>>8))&255;bytes.set(new TextEncoder().encode('%PDF-1.7'));
    const c=await (await fetch('/api/auth/csrf')).json();const r=await fetch('/api/deals/${sale}/documents',{method:'POST',headers:{'Content-Type':'application/pdf','X-CSRF-Token':c.csrfToken,'X-EstateOS-Organization':'${org}','X-File-Name':'scan.pdf','X-Document-Item':'FORM_F','X-Document-Label':'','X-Document-Identity':''},body:bytes});
    const digest=await crypto.subtle.digest('SHA-256',bytes);return {status:r.status,size:bytes.length,hash:[...new Uint8Array(digest)].map(b=>b.toString(16).padStart(2,'0')).join('')}})()`, 120000);
  const scan = (await stock()).find(item => item.item === "FORM_F"); assert.equal(large.status, 201);
  const [kept] = await getStorage(authApp).bucket(BUCKET).file(scan.storagePath).download();
  assert.deepEqual([kept.length, createHash("sha256").update(kept).digest("hex")], [large.size, large.hash], "a large file is stored whole");
  await load(`/deals/${sale}`, inPapers("Power of attorney"), phone); await fits("documents card"); await evaluate(`${papers}.scrollIntoView()`); await pause(300); await screenshot("documents-card-phone");
  await load(`/deals/${sale}`, inPapers("Power of attorney"));
  await press("Remove form-a.png"); await waitFor(`${state("FORM_A")} === 'MISSING' && ${inPapers("Removed (1)")}`, "the removed file");
  assert.equal((await download(contentOf(files[1]))).status, 404, "a removed file cannot be opened"); assert.equal(await stored3(files[1].storagePath), true, "but it is kept");
  await evaluate(`${papers}.querySelector('details').open = true`); assert.ok(!await evaluate("!!document.querySelector('button[aria-label=\"Delete form-a.png for good\"]')"), "an agent cannot delete for good");
  assert.equal((await send(`/api/deals/${sale}/documents/${files[1].id}/delete`, {reason: "Not mine to do"})).status, 403);
  await press("Restore form-a.png"); await waitFor(`${state("FORM_A")} === 'RECEIVED' && !${inPapers("Removed (")}`, "the restored file");
  pass("Uploads the screen would never send are refused; an agent removes and restores their own file but cannot delete it for good");

  await signIn("owner-a");
  assert.equal(await post(sale, {item: "TITLE_DEED", name: "owner-deed.pdf"}), 201);
  await load(`/deals/${sale}`, inPapers("Power of attorney"));
  await press("Remove poa.pdf"); await waitFor(inPapers("Removed (1)"), "the owner's removal");
  await evaluate(`${papers}.querySelector('details').open = true`); await press("Delete poa.pdf for good");
  await waitFor(seen("at least five years"), "the warning about records"); await screenshot("documents-delete");
  await field("Reason", "Belongs to another client"); await dialogButton("Delete for good"); await waitFor(`${closed} && !${inPapers("Removed (")} && ${seen("Document deleted for good")}`, "the deletion");
  files = await stock(); const gone = files.find(item => item.item === "OTHER");
  assert.deepEqual([gone.status, gone.fileName, gone.deleteReason, await stored3(gone.storagePath)], ["DELETED", "", "Belongs to another client", false]);
  assert.equal((await download(contentOf(passport))).status, 200); assert.deepEqual((await opened()).map(item => item.actorUid), ["agent-a", "owner-a"]);
  pass("An owner deletes a removed file for good with a reason: the file is gone, the record of it stays");

  await signIn("agent-a");
  const deed = files.find(item => item.item === "TITLE_DEED");
  assert.equal((await send(`/api/deals/${sale}/documents/${deed.id}/remove`)).status, 403, "not their own upload");
  /** What a person without access to the files gets: no file, no name, whatever they ask. */
  const refused = async (status, organization = org) => {
    assert.equal((await download(contentOf(passport))).status, 404); assert.equal(await post(sale, {organization}), status);
    for (const action of ["remove", "restore"]) assert.equal((await send(`/api/deals/${sale}/documents/${passport.id}/${action}`, {}, "POST", organization)).status, 404);
    assert.equal((await send(`/api/deals/${sale}/checklist`, {needed: true, item: "NOC"}, "POST", organization)).status, status);
  };
  await signIn("manager-a");
  await load(`/deals/${sale}`, `${state("BUYER_ID")} === 'RECEIVED'`); await screenshot("documents-colleague");
  assert.ok(await evaluate(inPapers("Only the responsible agent, owners and administrators can open the files.")));
  const colleaguePage = (await api(`/deals/${sale}`)).body; assert.doesNotMatch(colleaguePage, /passport copy|form-a\.png|owner-deed/, "a colleague's page does not even name the files");
  assert.ok(!await evaluate(`!!${papers}.querySelector('button')`)); await refused(403);
  await signIn("owner-b"); await refused(404, f.orgB);
  await signIn("owner-a");
  const {revision} = (await row("query ($o: UUID!, $id: UUID!) { deal(key: {organizationId: $o, id: $id}) {revision} }", sale)).deal;
  assert.equal((await send(`/api/deals/${sale}/agent`, {revision, membershipId: f.memberManagerA}, "PATCH")).status, 200);
  await signIn("agent-a"); await refused(403);
  await signIn("manager-a"); assert.equal((await download(contentOf(passport))).status, 200, "the new agent can open them");
  await command("Network.clearBrowserCookies"); await load("/api/auth/csrf"); assert.equal((await download(contentOf(passport))).status, 401);
  assert.deepEqual((await opened()).map(item => item.actorUid), ["agent-a", "owner-a", "manager-a"], "a refused request is never recorded as an opening");
  pass("A colleague with only a share, another company, the previous agent and a signed-out visitor get no file");

  // ------------------------------------------------------------ figures (D4.1)
  const day = new Intl.DateTimeFormat("en-CA", {timeZone: "Asia/Dubai"}).format(new Date()), now = new Date().toISOString(), KEY = "constructor";
  const put = (type, data) => dc.executeGraphql(`mutation ($data: ${type[0].toUpperCase() + type.slice(1)}_Data!) { ${type}_insert(data: $data) }`, {variables: {data: {organizationId: org, id: randomUUID(), ...data}}});
  const buyer = randomUUID(), soldId = randomUUID(), renewal = randomUUID(), campaignId = randomUUID();
  await put("lead", {id: buyer, fullName: "Campaign Buyer", status: "WON", assignedMembershipId: f.memberAgentA, ...people});
  await put("leadAttribution", {leadId: buyer, channel: "LANDING_PAGE", platform: "google", utmCampaign: "Constructor", campaignKey: KEY, capturedAt: now});
  await put("campaign", {id: campaignId, name: "Constructor", campaignKey: KEY, platform: "google", status: "ACTIVE", currency: "AED", createdByUid: "owner-a"});
  await put("campaignSpend", {campaignId, source: "MANUAL", spentFrom: day, spentTo: day, amountMinor: "500000", currency: "AED", enteredByUid: "owner-a"});
  await put("deal", {id: soldId, leadId: buyer, dealType: "OFF_PLAN_SALE", status: "WON", stage: "OQOOD_REGISTERED", propertyText: "Palm 7", priceMinor: "200000000", closedAt: now, responsibleMembershipId: f.memberAgentA, ...people});
  // 51,234 less the partner's 10,000 is 41,234: an amount that appears nowhere else.
  await put("dealFee", {dealId: soldId, payer: "DEVELOPER", baseMinor: "200000000", amountMinor: "5123400", vatBps: 500, vatMinor: "256170", partnerBps: 0, partnerMinor: "1000000", agentsMinor: "0", agencyMinor: "4123400", status: "RECEIVED", ...people});
  await put("deal", {id: renewal, leadId: buyer, dealType: "RENTAL", propertyText: "Palm 8", priceMinor: "12000000", expectedCompletion: "2026-01-01", winRequestedAt: now, winRequestedByUid: "agent-a", responsibleMembershipId: f.memberOwnerA, ...people});
  const closedDeals = (await dc.executeGraphql("query ($o: UUID!) { deals(where: {organizationId: {eq: $o}}, limit: 100) {status dealType closedAt responsibleMembershipId} }", {variables: {o: org}})).data.deals;
  const counted = (status, member) => closedDeals.filter(item => item.status === status && (!member || uuid(item.responsibleMembershipId) === uuid(member))).length;
  /** The number under a figure's label on the dashboard. */
  const figure = label => evaluate(`Number([...document.querySelectorAll('[data-testid=dashboard-deals] dt')].find(e=>e.textContent.startsWith(${JSON.stringify(label)}))?.parentElement.querySelector('dd span').textContent)`);
  const reportHas = value => evaluate(`document.querySelector('[data-testid=deal-report]').innerText.includes(${JSON.stringify(value)})`);

  await signIn("owner-a");
  await load("/workspace/dashboard", "!!document.querySelector('[data-testid=dashboard-deals]')");
  assert.deepEqual([await figure("Open now"), await figure("Won in"), await figure("Waiting for approval")], [counted("OPEN"), counted("WON"), 1]);
  assert.ok(await evaluate(seen("1 past the expected date")));
  await evaluate("document.querySelector('[data-testid=dashboard-deals]').scrollIntoView({block:'center'})"); await pause(900); await screenshot("figures-dashboard");
  await clickText("1 past the expected date", "a");
  await waitFor(`location.search.includes('due=late') && ${seen("Palm 8")} && ${seen("1 deal · Page 1 of 1")}`, "the late deals");
  await load("/deals?view=list&due=approval", seen("Palm 8")); assert.ok(await evaluate(seen("1 deal · Page 1 of 1")));
  await load("/workspace/dashboard", "!!document.querySelector('[data-testid=dashboard-deals]')", phone); await fits("dashboard");
  await evaluate("document.querySelector('[data-testid=dashboard-deals]').scrollIntoView({block:'center'})"); await pause(900); await screenshot("figures-dashboard-phone");
  pass("The dashboard counts the company's deals for the owner, and its figures open the matching list");

  await load("/workspace/reports", "!!document.querySelector('nav[aria-label=Reports]')"); await clickText("Deals", "nav[aria-label=Reports] a");
  await waitFor("!!document.querySelector('[data-testid=deal-report]')", "the Deals report");
  for (const value of ["Commission on the won deals", "Won by agent", "Off-plan sale", "By kind of deal"]) assert.ok(await reportHas(value), value);
  assert.ok(await evaluate("!!document.querySelector('[data-testid=deal-report] .recharts-bar-rectangle')"), "the chart is drawn");
  await pause(700); await screenshot("figures-report"); await evaluate("document.querySelector('[data-testid=deal-report] details').open=true;document.querySelector('[data-testid=deal-report] details').scrollIntoView({block:'center'})"); await pause(300); await screenshot("figures-report-lower");
  await load("/workspace/reports/deals", "!!document.querySelector('[data-testid=deal-report]')", phone); await fits("Deals report"); await screenshot("figures-report-phone");
  await load("/workspace/reports/deals?from=2026-13-01", seen("Choose real dates.")); await load("/workspace/reports/deals?from=2020-01-01&to=2020-01-31", seen("No deals were won in this period."));
  pass("The Deals report opens from Reports, draws the chart, and says what is wrong with dates it cannot use");

  await load("/workspace/marketing", "!!document.querySelector('[data-testid=campaign-deals]')");
  for (const value of ["AED 41,234", "AED 8.25", "AED 5,000"]) assert.ok(await evaluate(seen(value)), value);
  await screenshot("figures-marketing");
  await load(`/workspace/marketing/campaigns/${KEY}`, "!!document.querySelector('[data-testid=campaign-deals]')");
  for (const value of ["AED 41,234 received", "AED 8.25", "AED 2,000,000 in sales", "AED 120,000 a year in rent"]) assert.ok(await evaluate(seen(value)), value);
  await screenshot("figures-campaign");
  await load("/workspace/marketing", "!!document.querySelector('[data-testid=campaign-deals]')", phone); await fits("Marketing"); await screenshot("figures-marketing-phone");
  pass("Marketing shows a campaign's deals, its revenue without VAT and after the partner, and the return on its spend");

  await signIn("manager-a");
  await load("/workspace/marketing", "!!document.querySelector('[data-testid=campaigns-table]')");
  for (const path of ["/workspace/marketing", `/workspace/marketing/campaigns/${KEY}`, "/workspace/reports/deals", "/workspace/dashboard"]) assert.doesNotMatch((await api(path)).body, /41,234|4123400|5123400|Return per AED|Commission on the won deals|Won by agent/, `a manager's ${path}`);
  await signIn("agent-a");
  await load("/workspace/dashboard", "!!document.querySelector('[data-testid=dashboard-deals]')");
  assert.deepEqual([await figure("Open now"), await figure("Won in")], [counted("OPEN", f.memberAgentA), counted("WON", f.memberAgentA)]);
  assert.ok(!await evaluate(seen("Waiting for approval")));
  for (const path of ["/workspace/reports/deals", "/workspace/dashboard"]) assert.doesNotMatch((await api(path)).body, /41,234|4123400|5123400|Commission on the won deals|Won by agent/, `an agent's ${path}`);
  await signIn("owner-b");
  assert.doesNotMatch((await api("/workspace/marketing")).body, /41,234|Constructor/); assert.doesNotMatch((await api("/workspace/reports/deals")).body, /41,234|Palm 7/);
  pass("Managers and agents get their own deals only and no commission, and another company sees none of it");

  // ------------------------------------------------------------ connections (D4.2)
  const colleagueLead = randomUUID(), code = value => `D-${uuid(value).slice(0, 8).toUpperCase()}`;
  await put("lead", {id: colleagueLead, fullName: "Private Lead", status: "QUALIFIED", assignedMembershipId: f.memberOwnerA, phone: "+971500000099", ...people});
  await signIn("owner-a");
  const definition = {schemaVersion: 1, name: "E2E NOC received", description: "", trigger: "deal.stage_changed", conditions: {field: "deal.stage", operator: "eq", value: "NOC_RECEIVED"}, steps: [
    {id: "task", type: "task.create", title: "Book the transfer for {{deal.reference}}", dueMinutes: 60}, {id: "tell", type: "notification.create", audience: "ASSIGNEE", title: "{{deal.reference}} has its NOC", message: "Book the transfer."}]};
  assert.equal((await send("/api/automations", {definition: {...definition, steps: [{id: "x", type: "lead.reassign", reason: "x", expiresInMinutes: 60}]}})).status, 400, "a deal workflow cannot move people");
  const made = await send("/api/automations", {definition}); assert.equal(made.status, 201, JSON.stringify(made.body));
  for (const [action, extra] of [["submit"], ["approve", {versionNumber: 1}], ["activate"]]) {
    const {workflow} = (await api(`/api/automations/${made.body.data.id}`)).body.data, done = await send(`/api/automations/${made.body.data.id}/transition`, {action, expectedRevision: workflow.revision, ...extra});
    assert.equal(done.status, 200, `${action}: ${JSON.stringify(done.body)}`);
  }
  const linked = (await send("/api/deals", {leadId: colleagueLead, type: "READY_SALE", propertyText: "Downtown 77", price: "3,100,000", responsibleMembershipId: f.memberAgentA, notes: "PRIVATE-NOTE"})).body.data.id;
  const change = async body => { const {deal} = await row("query ($o: UUID!, $id: UUID!) { deal(key: {organizationId: $o, id: $id}) {revision} }", linked), result = await send(`/api/deals/${linked}/move`, {...body, revision: deal.revision}); assert.equal(result.status, 200, JSON.stringify(result.body)); };
  const ticked = async () => { for (let index = 0; index < 2; index++) { const response = await fetch(origin + "/api/internal/automations/tick", {method: "POST", headers: {Authorization: `Bearer ${workerSecret}`}}), body = await response.json(); assert.deepEqual([response.status, body.data.errors], [200, 0], serverLog.slice(-1500)); } };
  const dealTasks = async () => (await dc.executeGraphql("query ($id: UUID!) { workTasks(where: {dealId: {eq: $id}}) {title assignedMembershipId leadId} }", {variables: {id: linked}})).data.workTasks;
  await change({action: "STAGE", stage: "FORM_F_SIGNED", acceptMissing: true}); await ticked(); assert.deepEqual(await dealTasks(), [], "the condition does not match yet");
  await change({action: "STAGE", stage: "NOC_RECEIVED", acceptMissing: true}); await ticked();
  assert.deepEqual((await dealTasks()).map(item => [item.title, uuid(item.assignedMembershipId), item.leadId]), [[`Book the transfer for ${code(linked)}`, uuid(f.memberAgentA), null]]);
  await change({action: "WIN", acceptMissing: true}); await ticked(); assert.equal((await dealTasks()).length, 1, "winning is not also a stage change");
  const written = (await dc.executeGraphql("query ($id: UUID!) { automationEvents(where: {targetId: {eq: $id}}, orderBy: [{createdAt: ASC}]) {triggerType} }", {variables: {id: linked}})).data.automationEvents.map(item => item.triggerType);
  assert.deepEqual(written, ["deal.created", "deal.stage_changed", "deal.stage_changed", "deal.won"]);
  await signIn("agent-a");
  await load("/workspace/tasks", seen(`Book the transfer for ${code(linked)}`)); await screenshot("connections-task");
  assert.equal((await api(`/api/leads/${colleagueLead}`)).status, 403, "the task does not open a colleague's lead");
  assert.ok((await dc.executeGraphql("query ($id: UUID!) { inAppNotifications(where: {dealId: {eq: $id}, type: {eq: AUTOMATION}}) {leadId} }", {variables: {id: linked}})).data.inAppNotifications.every(item => item.leadId === null));
  await load("/workspace/tasks", seen(`Deal ${code(linked)}`)); await clickText(`Book the transfer for ${code(linked)}`, "a"); await waitFor(`location.pathname.startsWith("/deals/") && ${seen("Downtown 77")}`, "the task opens the deal");
  pass("A workflow reminds the deal's agent when the deal reaches a stage, once, without opening the colleague's lead");

  /** One Copilot question; returns what the model was given and the cards the person sees. */
  const ask = async (tool, input) => {
    const result = await send("/api/ai/chat", {message: `TOOL ${tool} ${JSON.stringify(input)}`}), lines = String(result.body).split("\n").filter(Boolean).map(line => JSON.parse(line));
    assert.ok(lines.some(line => line.type === "text" && line.text.includes("Done.")), JSON.stringify(result.body));
    return {given: asked.at(-1), cards: lines.filter(line => line.type === "cards").flatMap(line => line.cards), conversation: lines.find(line => line.type === "start").conversationId};
  };
  const every = {search: "", status: "ANY", dealType: "ANY", stage: "ANY", onlyMine: false, agentName: "", minPrice: 0, maxPrice: 0, completionFrom: "", completionTo: "", limit: 25};
  const hidden = /41,234|4123400|5123400|Partner Realty|PRIVATE-NOTE|passport|INV-7|\+9715|@example\.test|deposit/i;
  const agentsView = await ask("searchDeals", every);
  assert.ok(agentsView.given.includes(code(linked)) && !agentsView.given.includes(code(renewal)), "an agent's Copilot finds the agent's deals only"); assert.doesNotMatch(agentsView.given, hidden);
  assert.ok(agentsView.cards.length && agentsView.cards.every(card => card.kind === "deal" && card.link.startsWith("/deals/")));
  const details = await ask("getDealDetails", {dealId: linked});
  assert.match(details.given, /Moved to NOC received/); assert.match(details.given, /leadLink\\*":null/); assert.doesNotMatch(details.given, hidden);
  assert.match((await ask("getDealDetails", {dealId: renewal})).given, /NOT_FOUND/, "a colleague's deal by its ID");
  await signIn("owner-a");
  assert.match((await ask("getDealDetails", {dealId: sale})).given, /AED 2,000,000/); assert.doesNotMatch(asked.at(-1), hidden);
  const byReference = await ask("searchDeals", {...every, search: code(linked).toLowerCase()}); assert.deepEqual(byReference.cards.map(card => uuid(card.id)), [uuid(linked)]);
  assert.deepEqual((await ask("searchDeals", {...every, search: "Downtown", status: "WON", dealType: "READY_SALE", minPrice: 3_000_000, maxPrice: 3_200_000})).cards.map(card => uuid(card.id)), [uuid(linked)]);
  assert.deepEqual((await ask("searchDeals", {...every, search: "Downtown", minPrice: 3_200_000})).cards, []);
  const saved = await api(`/api/ai/conversations/${byReference.conversation}`), shownCards = body => body.data.messages.flatMap(item => item.cards.map(card => card.kind));
  assert.deepEqual(shownCards(saved.body), ["deal"]);
  const onPhone = await fetch(`${origin}/api/ai/conversations/${byReference.conversation}`, {headers: {Authorization: `Bearer ${await idToken("owner-a")}`, "X-EstateOS-Organization": org}}), phoneBody = await onPhone.json();
  assert.equal(onPhone.status, 200, JSON.stringify(phoneBody)); assert.deepEqual(shownCards(phoneBody), [], "installed phone apps do not know deal cards"); assert.equal(phoneBody.data.messages.length, saved.body.data.messages.length);
  await load("/ai-copilot", seen("TOOL searchDeals")); await clickText(`TOOL searchDeals {"search":"d-`); await waitFor(seen(code(linked)), "the deal's card in the conversation"); await pause(500); await screenshot("connections-copilot");
  await signIn("owner-b"); assert.match((await api("/api/ai/chat", {method: "POST", headers: {"X-EstateOS-Organization": f.orgB}, body: JSON.stringify({message: `TOOL getDealDetails ${JSON.stringify({dealId: linked})}`})})).body, /Done/); assert.match(asked.at(-1), /NOT_FOUND/);
  pass("The Copilot reads deals with the person's own access, and is never given commission, documents, notes or contact details");

  assert.deepEqual(exceptions.filter(message => !/ResizeObserver/.test(message)), [], "no uncaught browser exceptions");
  console.log(`\n${checks} deal end-to-end checks passed.`);
} catch (error) { failure = error; await screenshot("deals-failure").catch(() => {}); } finally {
  try { socket?.close(); } catch { /* closed */ }
  stop(browser); stop(server); model.close();
  await deleteApp(authApp).catch(() => {}); for (const sqlApp of sqlApps) await deleteApp(sqlApp).catch(() => {});
}
if (failure) { console.error(failure); console.error(`--- Next.js server log (tail) ---
${serverLog.slice(-6000)}`); process.exit(1); }
process.exit(0);
