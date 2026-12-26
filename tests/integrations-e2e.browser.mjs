import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer as createHttpServer } from "node:http";
import { createRequire } from "node:module";
import { createServer } from "node:net";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { deleteApp, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { localDataConnect } from "../scripts/sql-connect-local.mjs";
import { fixture as f } from "./fixtures/sql-connect-fixtures.mjs";

// Phase 8A to 8C against the real app: Settings → Integrations, API keys, the public API over HTTP, the Zapier app's
// own code calling that API, and the webhook worker. Run through `npm run test:integrations:e2e`. Synthetic people on
// isolated emulators. The test server's webhooks go to a receiver in this
// file (fixtures/webhook-receiver-preload.mjs), so nothing is ever sent to another computer.
const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const workspace = process.env.ESTATEOS_E2E_WORKSPACE, executable = process.env.ESTATEOS_TEST_BROWSER, authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST;
if (!workspace || !executable || !authHost?.startsWith("127.0.0.1:") || process.env.GCLOUD_PROJECT !== "demo-estateos-test") throw new Error("Run npm run test:integrations:e2e; this script needs the isolated emulators it starts.");
if (process.env.DATA_CONNECT_EMULATOR_HOST !== "127.0.0.1:19999") throw new Error("Refusing to reset an unexpected SQL Connect emulator.");
writeFileSync(join(workspace, "tests-started"), new Date().toISOString());
const screens = join(workspace, "screens");
mkdirSync(screens, {recursive: true});
const pause = ms => new Promise(done => setTimeout(done, ms));
const password = "e2e-only-" + randomUUID();
let checks = 0;
/** Test-only secrets, made for this run and given to the isolated test server only. */
const workerSecret = randomBytes(36).toString("base64url"), vaultSecret = randomBytes(32).toString("base64");
const pass = message => { checks++; console.log(`✔ ${message}`); };

const {apps: sqlApps, dc} = localDataConnect();
const seed = readFileSync(join(root, "dataconnect", "seed_data.gql"), "utf8");
for (const operationName of ["ResetEstateOSIntegrations", "ResetEstateOSWebsites", "ResetEstateOS", "SeedEstateOS"]) await dc.executeGraphql(seed, {operationName});
const authApp = initializeApp({projectId: "demo-estateos-test"}, "integrations-e2e-auth");
for (const uid of ["owner-a", "agent-a", "owner-b"]) await getAuth(authApp).createUser({uid, email: `${uid}@example.test`, password, emailVerified: true});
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
/** The receiver: remembers each webhook message and answers the "hooks" address with the status the test chose. */
const received = [];
let answer = 200;
const receiver = createHttpServer((request, response) => {
  let body = "";
  request.on("data", chunk => { body += chunk; });
  request.on("end", () => { received.push({host: request.headers.host, path: request.url, headers: request.headers, body}); response.writeHead(request.headers.host.startsWith("hooks.") ? answer : 200).end("ignored"); });
});
await new Promise(done => receiver.listen(0, "127.0.0.1", done));
const preload = new URL("./fixtures/webhook-receiver-preload.mjs", import.meta.url).href;

let serverLog = "";
const server = spawn(process.execPath, [join(root, "node_modules/next/dist/bin/next"), "dev", "--hostname", "127.0.0.1", "--port", String(port)], {
  cwd: root, windowsHide: true, stdio: ["ignore", "pipe", "pipe"],
  env: {
    ...process.env, NEXT_TELEMETRY_DISABLED: "1", NODE_ENV: "test", __NEXT_PROCESSED_ENV: "true", ESTATEOS_NEXT_DIST_DIR: ".tmp/ai-e2e/next", ESTATEOS_TSCONFIG_PATH: ".tmp/ai-e2e/tsconfig.json",
    APP_ORIGIN: origin, FIREBASE_PROJECT_ID: "demo-estateos-test", NEXT_PUBLIC_FIREBASE_PROJECT_ID: "demo-estateos-test", NEXT_PUBLIC_FIREBASE_API_KEY: "demo-key", NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: "127.0.0.1", NEXT_PUBLIC_FIREBASE_APP_ID: "demo-app",
    RATE_LIMIT_BACKEND: "sql-connect", AUTOMATION_WORKER_SECRET: workerSecret, INBOX_TOKEN_ENCRYPTION_KEY: vaultSecret,
    ESTATEOS_E2E_RECEIVER_PORT: String(receiver.address().port), NODE_OPTIONS: `--import "${preload}"`,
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
async function waitFor(expression, description, attempts = 600) {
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

  /** One request to the public API, from outside the browser, as an app would make it. */
  const call = async (path, {key, method = "GET", body, headers = {}} = {}) => {
    const response = await fetch(`${origin}/api/v1${path}`, {method, headers: {...(key ? {Authorization: `Bearer ${key}`} : {}), ...(body ? {"Content-Type": "application/json"} : {}), ...headers}, ...(body ? {body: JSON.stringify(body)} : {})});
    return {status: response.status, body: await response.json(), headers: response.headers};
  };
  const post = (path, body = {}) => api(path, {method: "POST", headers: {"X-EstateOS-Organization": f.orgA}, body: JSON.stringify(body)});
  const tick = async () => {
    const response = await fetch(`${origin}/api/internal/automations/tick`, {method: "POST", headers: {Authorization: `Bearer ${workerSecret}`}});
    assert.equal(response.status, 200); return response.json();
  };
  const fill = (selector, value) => evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});if(!e)throw Error('Missing '+${JSON.stringify(selector)});Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event('input',{bubbles:true}));})()`);
  const click = id => evaluate(`(()=>{const e=document.querySelector('[data-testid=${JSON.stringify(id)}]');if(!e||e.disabled)throw Error('Missing or disabled: '+${JSON.stringify(id)});e.scrollIntoView({block:'center'});e.click();})()`);
  const seenText = value => `document.body.innerText.includes(${JSON.stringify(value)})`;
  const READY = "!!document.querySelector('[data-testid=apps-available]')";

  // ------------------------------------------------------------ who may open it
  await load("/api/auth/csrf");
  assert.equal((await api("/api/settings/integrations")).status, 401);
  await signIn("agent-a");
  assert.equal((await api("/api/settings/integrations")).status, 403);
  assert.equal((await post("/api/settings/integrations/keys", {name: "Agent key", scopes: ["leads:read"], expiresInDays: null})).status, 403);
  await load("/settings/integrations");
  assert.equal(await evaluate("!!document.querySelector('[data-testid=new-key]')"), false);
  pass("Signed-out people and agents cannot see integrations or create a key");

  // ------------------------------------------------------------ the screen
  await signIn("owner-a");
  await load("/settings/integrations", READY);
  assert.ok(await evaluate("!document.querySelector('[data-testid=integration-mailchimp] button, [data-testid=integration-mailchimp] a')"), "a planned app has no button");
  await screenshot("integrations-empty");
  await click("zapier-setup");
  await waitFor(seenText("Tested with a live Zapier account"), "the Zapier steps");
  await screenshot("integrations-zapier");
  await click("zapier-key");
  await waitFor("!!document.querySelector('#key-name')", "the key form");
  await screenshot("integrations-new-key");
  await click("create-key-submit");
  await waitFor("!!document.querySelector('[data-testid=new-api-key]')", "the new key");
  const key = await evaluate("document.querySelector('[data-testid=new-api-key]').textContent");
  assert.match(key, /^eos_[A-Za-z0-9_-]{43}$/);
  await screenshot("integrations-key-once");
  await clickText("Done", "[role=dialog] button");
  await waitFor("document.querySelectorAll('[data-testid=api-key-row]').length === 1", "the key in the list");
  await load("/settings/integrations", "document.querySelectorAll('[data-testid=api-key-row]').length === 1");
  assert.ok(!(await evaluate("document.documentElement.innerHTML")).includes(key), "the key is not on the page again");
  assert.ok(!JSON.stringify((await api("/api/settings/integrations")).body).includes(key));
  pass("An owner creates a key for Zapier, sees it once, and it never appears again");

  // ------------------------------------------------------------ the API
  assert.equal((await call("/me")).status, 401);
  assert.equal((await call("/me", {key: "eos_" + "x".repeat(43)})).status, 401);
  assert.equal((await api("/api/v1/me")).status, 401, "a browser session is not an API key");
  assert.equal((await fetch(`${origin}/api/settings/integrations`, {headers: {Authorization: `Bearer ${key}`}})).status, 401, "a key does not open the app's own endpoints");
  const me = await call("/me", {key});
  assert.equal(me.status, 200, JSON.stringify(me.body)); assert.equal(me.body.data.key.name, "Zapier"); assert.equal(me.headers.get("cache-control"), "no-store");
  pass("The API accepts a key only; the app's own endpoints accept a session only");

  const lead = {fullName: "Noor Example", email: "noor@example.test", phone: "+971500000321", source: "Typeform", note: "Prefers mornings", budgetMin: 1000000};
  const first = await call("/leads", {key, method: "POST", body: lead, headers: {"Idempotency-Key": "row-1"}});
  assert.equal(first.status, 201, JSON.stringify(first.body));
  const again = await call("/leads", {key, method: "POST", body: lead, headers: {"Idempotency-Key": "row-1"}});
  assert.deepEqual([again.status, again.body.data.id, again.headers.get("idempotent-replayed")], [200, first.body.data.id, "true"]);
  assert.equal((await call("/leads", {key, method: "POST", body: {...lead, fullName: "Someone Else"}, headers: {"Idempotency-Key": "row-1"}})).status, 409);
  const refused = await call("/leads", {key, method: "POST", body: {...lead, organizationId: f.orgB}});
  assert.deepEqual([refused.status, refused.body.error.message], [400, "Unknown field: organizationId."]);
  assert.equal((await call(`/leads/${first.body.data.id}/notes`, {key, method: "POST", body: {note: "Called back"}})).status, 201);
  assert.equal((await call("/leads?phone=%2B971500000321", {key})).body.data.length, 1);
  assert.equal((await call(`/leads/${f.leadB}`, {key})).status, 404, "company B's lead");
  assert.equal((await call(`/leads/${f.leadB}/notes`, {key, method: "POST", body: {note: "x"}})).status, 404);
  const leads = (await call("/leads?limit=100", {key})).body.data.map(item => item.id);
  assert.ok(leads.includes(first.body.data.id) && !leads.includes(f.leadB));
  for (const path of ["/contacts", "/listings"]) assert.equal((await call(path, {key})).status, 200, path);
  await load(`/leads/${first.body.data.id}`, seenText("Lead received from a connected app"));
  const shownSource = "[...document.querySelectorAll('dt')].find(e=>e.textContent.trim()==='Lead source')?.nextElementSibling?.textContent.trim()";
  assert.equal(await evaluate(shownSource), "Typeform");
  await screenshot("integrations-lead");
  const saved = (await api(`/api/leads/${first.body.data.id}`)).body.data.lead;
  const edited = await api(`/api/leads/${first.body.data.id}`, {method: "PATCH", headers: {"X-EstateOS-Organization": f.orgA}, body: JSON.stringify({
    fullName: "Noor Edited", email: lead.email, phone: lead.phone, sourceId: saved.sourceId, source: "Connected apps (API)", status: saved.status,
    transactionType: saved.transactionType, currency: saved.currency, priority: saved.priority, branchId: saved.branchId, assignedMembershipId: saved.assignedMembershipId})});
  assert.equal(edited.status, 200, JSON.stringify(edited.body));
  await load(`/leads/${first.body.data.id}`, seenText("Noor Edited"));
  assert.equal(await evaluate(shownSource), "Typeform", "an edit keeps the source the app sent");
  pass("An app adds a lead once, adds a note, reads only its own company, and the lead's history says where it came from");

  const narrow = (await post("/api/settings/integrations/keys", {name: "Website form", scopes: ["leads:write"], expiresInDays: 30})).body.data.key;
  const added = await call("/leads", {key: narrow, method: "POST", body: {fullName: "Form Person", email: "form@example.test"}});
  assert.equal(added.status, 201); assert.deepEqual(Object.keys(added.body.data).sort(), ["id", "url"], "a write-only key reads nothing back");
  for (const path of ["/leads", "/contacts", "/listings"]) assert.equal((await call(path, {key: narrow})).status, 403, path);
  assert.equal((await call("/webhooks", {key: narrow, method: "POST", body: {url: "https://hooks.estateos-e2e.alt/", event: "lead.created"}})).status, 403);
  pass("A key that may only create leads cannot read or subscribe to anything");

  // ------------------------------------------------------------ the Zapier app's own code
  const zapierRoot = join(root, "integrations", "zapier");
  assert.ok(existsSync(join(zapierRoot, "node_modules")), "Run npm ci in integrations/zapier first.");
  const load3 = createRequire(join(zapierRoot, "package.json"));
  process.env.ESTATEOS_URL = origin;
  const App = load3("./index"), run = load3("zapier-platform-core").createAppTester(App), authData = {apiKey: key};
  assert.equal((await run(App.authentication.test, {authData})).keyName, "Zapier");
  const inputData = {fullName: "Zapier Person", email: "zapier@example.test", phone: "", source: "Google Forms", uniqueId: "response 7"};
  const created = await run(App.creates.create_lead.operation.perform, {authData, inputData});
  assert.equal((await run(App.creates.create_lead.operation.perform, {authData, inputData})).id, created.id, "the same response again");
  assert.equal((await run(App.searches.find_lead.operation.perform, {authData, inputData: {email: "zapier@example.test"}}))[0].id, created.id);
  assert.equal((await run(App.creates.add_note.operation.perform, {authData, inputData: {leadId: created.id, note: "From a Zap"}})).added, true);
  const subscriptions = [];
  for (const trigger of Object.values(App.triggers)) {
    const examples = await run(trigger.operation.performList, {authData});
    for (const example of examples) assert.deepEqual(Object.keys(example), Object.keys(trigger.operation.sample), trigger.key);
    subscriptions.push([trigger, await run(trigger.operation.performSubscribe, {authData, targetUrl: `https://zapier.estateos-e2e.alt/${trigger.key}`})]);
  }
  assert.equal((await api("/api/settings/integrations")).body.data.webhooks.length, subscriptions.length);
  assert.equal((await call(`/webhooks/${subscriptions[0][1].id}`, {key: narrow, method: "DELETE"})).status, 403);
  for (const [trigger, subscribeData] of subscriptions.slice(1)) await run(trigger.operation.performUnsubscribe, {authData, subscribeData});
  assert.equal((await api("/api/settings/integrations")).body.data.webhooks.length, 1);
  pass("The Zapier app connects, creates and finds a lead, adds a note, and subscribes and unsubscribes every trigger");

  // ------------------------------------------------------------ webhooks and the worker
  for (const url of ["http://example.com/", "https://127.0.0.1/", "https://localhost/", "https://169.254.169.254/latest"]) assert.equal((await post("/api/settings/integrations/webhooks", {name: "Bad", url, events: ["lead.created"]})).status, 400, url);
  await load("/settings/integrations", "document.querySelectorAll('[data-testid=webhook-row]').length === 1");
  await click("add-webhook");
  await waitFor("!!document.querySelector('#webhook-url')", "the webhook form");
  await fill("#webhook-name", "Our own system"); await fill("#webhook-url", "https://hooks.estateos-e2e.alt/estateos");
  await screenshot("integrations-add-webhook");
  await click("add-webhook-submit");
  await waitFor("!!document.querySelector('[data-testid=new-webhook-secret]')", "the signing secret");
  const secret = await evaluate("document.querySelector('[data-testid=new-webhook-secret]').textContent");
  assert.match(secret, /^whsec_/);
  await clickText("Done", "[role=dialog] button");
  await waitFor("document.querySelectorAll('[data-testid=webhook-row]').length === 2", "the webhook in the list");
  await call("/leads", {key, method: "POST", body: {fullName: "Event Person", email: "event@example.test"}});
  answer = 500;
  const worked = await tick();
  assert.ok(JSON.stringify(worked).includes("webhooks"), JSON.stringify(worked));
  const to = host => received.filter(item => item.host === `${host}.estateos-e2e.alt`);
  const [attempt] = to("hooks"), message = JSON.parse(attempt.body);
  assert.equal(to("hooks").length, 1, "only the event after it was added");
  assert.deepEqual([message.type, message.data.lead.fullName, attempt.headers["estateos-event"]], ["lead.created", "Event Person", "lead.created"]);
  // The check from docs/PUBLIC_API.md.
  const [, time, signature] = /^t=(\d+),v1=([0-9a-f]{64})$/.exec(attempt.headers["estateos-signature"]);
  assert.equal(signature, createHmac("sha256", secret).update(`${time}.${attempt.body}`).digest("hex"));
  assert.ok(Math.abs(Date.now() / 1000 - Number(time)) < 120);
  const newLead = App.triggers.new_lead.operation;
  const [zapItem] = await run(newLead.perform, {authData, cleanedRequest: JSON.parse(to("zapier").at(-1).body)});
  assert.deepEqual([Object.keys(zapItem), Object.keys(zapItem.lead)], [Object.keys(newLead.sample), Object.keys(newLead.sample.lead)], "a real event has the shape Zapier was promised");
  pass("An event reaches its address signed with that address's secret, and the Zapier app reads it");

  await load("/settings/integrations", seenText("Failing since"));
  assert.ok(await evaluate("!!document.querySelector('[data-testid=apps-connected] [data-testid=integration-zapier]')"), "a used Zapier key shows as connected");
  await screenshot("integrations-webhooks");
  const ours = async () => (await api("/api/settings/integrations")).body.data.webhooks.find(item => item.name === "Our own system");
  const webhookId = (await ours()).id;
  const sent = async () => (await api(`/api/settings/integrations/webhooks/${webhookId}/deliveries`)).body.data.deliveries;
  assert.deepEqual((await sent()).map(item => [item.event, item.status, item.attempts, item.errorCode]), [["lead.created", "PENDING", 1, "HTTP_500"]]);
  await tick();
  assert.equal(to("hooks").length, 1, "waits for its retry time");
  await evaluate(`[...document.querySelectorAll('[aria-label="More for Our own system"]')][0].dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}))`);
  await evaluate(`document.querySelector('[aria-label="More for Our own system"]').click()`);
  await waitFor("[...document.querySelectorAll('[role=menuitem]')].length === 2", "the webhook menu");
  await clickText("Deliveries", "[role=menuitem]");
  await waitFor(seenText("Next attempt"), "the delivery list");
  await screenshot("integrations-deliveries");
  /** The retry's minute has passed. */
  const passTime = () => dc.executeGraphql(`mutation ($at: Timestamp!) { webhookDelivery_updateMany(where: {status: {eq: PENDING}}, data: {nextAttemptAt: $at}) }`, {variables: {at: new Date(Date.now() - 1000).toISOString()}});
  answer = 200; await passTime(); await tick();
  assert.equal(to("hooks").length, 2); assert.equal(JSON.parse(to("hooks")[1].body).id, message.id, "the same event ID on a retry");
  assert.deepEqual((await sent()).map(item => [item.status, item.attempts]), [["DELIVERED", 2]]);
  assert.equal((await ours()).failingSince, null);
  answer = 410;
  await call("/leads", {key, method: "POST", body: {fullName: "Late Person", email: "late@example.test"}});
  await tick();
  assert.deepEqual([(await ours()).on, (await ours()).offReason], [false, "GONE"]);
  pass("A failed delivery waits, is retried with the same ID and says why; an address that is gone is switched off");

  // ------------------------------------------------------------ revoking
  await load("/settings/integrations", "document.querySelectorAll('[data-testid=api-key-row]').length === 2");
  await evaluate("[...document.querySelectorAll('[data-testid=api-key-row]')].find(row=>row.textContent.includes('Zapier')).querySelector('button').click()");
  await waitFor("!!document.querySelector('[data-testid=revoke-confirm]')", "the confirmation");
  await click("revoke-confirm");
  await waitFor(seenText("the app's key was revoked"), "the app's webhook is switched off");
  const stopped = await call("/me", {key});
  assert.deepEqual([stopped.status, stopped.body.error.message], [401, "This API key was revoked."]);
  await assert.rejects(() => run(App.authentication.test, {authData}), /This API key was revoked/);
  assert.ok(await evaluate("!!document.querySelector('[data-testid=apps-available] [data-testid=integration-zapier]')"), "a revoked key is no connection");
  await screenshot("integrations-revoked");
  pass("Revoking a key stops the app at once and switches its webhooks off");

  await signIn("owner-b");
  const theirs = (await api("/api/settings/integrations")).body.data;
  assert.deepEqual([theirs.keys.length, theirs.webhooks.length], [0, 0]);
  pass("Another company sees none of it");

  await signIn("owner-a");
  await load("/settings/integrations", READY, {width: 390, height: 844, mobile: true});
  assert.ok(await evaluate("document.documentElement.scrollWidth <= innerWidth + 1"), "no sideways scrolling on a phone");
  await screenshot("integrations-phone");
  pass("The screen fits a phone");

  assert.deepEqual(exceptions.filter(message => !/ResizeObserver/.test(message)), [], "no uncaught browser exceptions");
  console.log(`\n${checks} integration end-to-end checks passed.`);
} catch (error) { failure = error; } finally {
  try { socket?.close(); } catch { /* closed */ }
  stop(browser); stop(server); receiver.close();
  await deleteApp(authApp).catch(() => {}); for (const sqlApp of sqlApps) await deleteApp(sqlApp).catch(() => {});
}
if (failure) { console.error(failure); console.error(`--- Next.js server log (tail) ---
${serverLog.slice(-6000)}`); process.exit(1); }
process.exit(0);
