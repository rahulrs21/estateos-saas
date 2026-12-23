import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { deleteApp, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { localDataConnect } from "../scripts/sql-connect-local.mjs";
import { fixture as f } from "./fixtures/sql-connect-fixtures.mjs";

// Video calls against the real app, real sessions, real SQL Connect authorization and a real LiveKit
// server on this computer. Run through `npm run test:video:e2e` with livekit-server in .tmp/livekit
// (docs/VIDEO_CALLS.md#testing) or LIVEKIT_SERVER_BIN. Three browsers with Chrome's test camera and
// microphone: a host, a colleague and a client without an account. Nothing leaves this computer.
// VIDEO_E2E_PART=calls, =extras, =sound, =ring, =push or =mobile runs one part on its own.
// VIDEO_E2E_UNCONFIGURED=1 checks only what people see before LiveKit is connected.
const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const workspace = process.env.ESTATEOS_E2E_WORKSPACE, executable = process.env.ESTATEOS_TEST_BROWSER, authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST;
if (!workspace || !executable || !authHost?.startsWith("127.0.0.1:") || process.env.GCLOUD_PROJECT !== "demo-estateos-test") throw new Error("Run npm run test:video:e2e; this script needs the isolated emulators it starts.");
if (process.env.DATA_CONNECT_EMULATOR_HOST !== "127.0.0.1:19999") throw new Error("Refusing to reset an unexpected SQL Connect emulator.");
const unconfigured = process.env.VIDEO_E2E_UNCONFIGURED === "1", part = process.env.VIDEO_E2E_PART ?? "all";
const livekitBinary = process.env.LIVEKIT_SERVER_BIN ?? join(root, ".tmp", "livekit", process.platform === "win32" ? "livekit-server.exe" : "livekit-server");
if (!unconfigured && !existsSync(livekitBinary)) throw new Error("Put livekit-server in .tmp/livekit or set LIVEKIT_SERVER_BIN (docs/VIDEO_CALLS.md#testing).");
writeFileSync(join(workspace, "tests-started"), new Date().toISOString());
const screens = join(workspace, "screens");
mkdirSync(screens, {recursive: true});
const pause = ms => new Promise(done => setTimeout(done, ms));
const password = "e2e-only-" + randomUUID();
let checks = 0;
const pass = message => { checks++; console.log(`✔ ${message}`); };

const {apps: sqlApps, dc} = localDataConnect();
const seed = readFileSync(join(root, "dataconnect", "seed_data.gql"), "utf8");
for (const operationName of ["ResetEstateOSWebsites", "ResetEstateOS", "SeedEstateOS"]) await dc.executeGraphql(seed, {operationName});
const sql = async (query, variables = {}) => (await dc.executeGraphql(query, {variables})).data;
const leadId = randomUUID();
await sql(`mutation ($org: UUID!, $id: UUID!, $owner: UUID!) { lead_insert(data: {organizationId: $org, id: $id, fullName: "Layla Haddad", email: "layla@example.test", status: NEW, assignedMembershipId: $owner, createdByUid: "owner-a", updatedByUid: "owner-a"}) }`, {org: f.orgA, id: leadId, owner: f.memberOwnerA});
const authApp = initializeApp({projectId: "demo-estateos-test"}, "video-e2e-auth");
for (const uid of ["owner-a", "agent-a", "manager-a", "owner-b"]) await getAuth(authApp).createUser({uid, email: `${uid}@example.test`, password, emailVerified: true});
async function idToken(uid) {
  const response = await fetch(`http://${authHost}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-key`, {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify({email: `${uid}@example.test`, password, returnSecureToken: true})});
  return (await response.json()).idToken;
}

async function freePort() {
  const reservation = createServer();
  await new Promise(done => reservation.listen(0, "127.0.0.1", done));
  const {port} = reservation.address();
  await new Promise(done => reservation.close(done));
  return port;
}
const port = await freePort(), origin = `http://127.0.0.1:${port}`;
const [livePort, liveTcp, liveUdp] = [await freePort(), await freePort(), await freePort()];
const liveKey = "e2e" + randomBytes(6).toString("hex"), liveSecret = randomBytes(32).toString("hex");
let serverLog = "", liveLog = "";
const capture = (child, add) => { child.stdout.on("data", add); child.stderr.on("data", add); return child; };
let livekit = null;
if (!unconfigured) {
  // The key pair is made for this run and passed in the environment, not written to a file.
  const config = {port: livePort, bind_addresses: ["127.0.0.1"], rtc: {tcp_port: liveTcp, udp_port: liveUdp, use_external_ip: false, node_ip: "127.0.0.1", enable_loopback_candidate: true}, webhook: {api_key: liveKey, urls: [`${origin}/api/video/webhook`]}, logging: {level: "info"}};
  livekit = capture(spawn(livekitBinary, [], {windowsHide: true, stdio: ["ignore", "pipe", "pipe"], env: {...process.env, LIVEKIT_CONFIG: JSON.stringify(config), LIVEKIT_KEYS: `${liveKey}: ${liveSecret}`}}), data => { liveLog = (liveLog + data).slice(-20000); });
}
const server = capture(spawn(process.execPath, [join(root, "node_modules/next/dist/bin/next"), "dev", "--hostname", "127.0.0.1", "--port", String(port)], {cwd: root, windowsHide: true, stdio: ["ignore", "pipe", "pipe"], env: {
  ...process.env, NEXT_TELEMETRY_DISABLED: "1", NODE_ENV: "test", __NEXT_PROCESSED_ENV: "true", ESTATEOS_NEXT_DIST_DIR: ".tmp/ai-e2e/next", ESTATEOS_TSCONFIG_PATH: ".tmp/ai-e2e/tsconfig.json",
  APP_ORIGIN: origin, FIREBASE_PROJECT_ID: "demo-estateos-test", NEXT_PUBLIC_FIREBASE_PROJECT_ID: "demo-estateos-test", NEXT_PUBLIC_FIREBASE_API_KEY: "demo-key", NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: "127.0.0.1", NEXT_PUBLIC_FIREBASE_APP_ID: "1:123456789012:web:e2e0000000000000000000",
  RATE_LIMIT_BACKEND: "sql-connect", LIVEKIT_URL: unconfigured ? "" : `ws://127.0.0.1:${livePort}`, LIVEKIT_API_KEY: unconfigured ? "" : liveKey, LIVEKIT_API_SECRET: unconfigured ? "" : liveSecret,
}}), data => { serverLog = (serverLog + data).slice(-30000); });
function stop(child) {
  if (!child || child.exitCode !== null) return;
  if (process.platform === "win32") { try { execFileSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], {stdio: "ignore", windowsHide: true}); } catch { /* stopped */ } } else child.kill("SIGKILL");
}

const profile = join(workspace, "browser-profile");
mkdirSync(profile, {recursive: true});
const browser = spawn(executable, ["--headless=new", "--disable-gpu", "--no-proxy-server", "--no-first-run", "--disable-default-apps", "--disable-background-networking", "--disable-component-update", "--allow-loopback-in-peer-connection", "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream",
  `--autoplay-policy=${part === "ring" ? "document-user-activation-required" : "no-user-gesture-required"}`, "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows", "--remote-debugging-port=0", "--user-data-dir=" + profile, "about:blank"], {windowsHide: true, stdio: "ignore"});
const exceptions = [];

function connect(url, onEvent) {
  const socket = new WebSocket(url), pending = new Map();
  let sequence = 0;
  socket.addEventListener("message", event => {
    const message = JSON.parse(event.data);
    if (!message.id) { onEvent?.(message); return; }
    const waiting = pending.get(message.id); pending.delete(message.id);
    if (message.error) waiting?.reject(new Error(message.error.message)); else waiting?.resolve(message.result);
  });
  const command = (method, params = {}, timeout = 60000) => new Promise((done, reject) => {
    const id = ++sequence, timer = setTimeout(() => { pending.delete(id); reject(new Error("Browser timeout: " + method)); }, timeout);
    pending.set(id, {resolve: value => { clearTimeout(timer); done(value); }, reject: error => { clearTimeout(timer); reject(error); }});
    socket.send(JSON.stringify({id, method, params}));
  });
  return new Promise((done, reject) => { socket.addEventListener("open", () => done({command, close: () => socket.close()}), {once: true}); socket.addEventListener("error", reject, {once: true}); });
}

/** One person: their own cookies, page and camera. */
async function person(control, devtools, name) {
  const {browserContextId} = await control.command("Target.createBrowserContext");
  const {targetId} = await control.command("Target.createTarget", {url: "about:blank", browserContextId, width: 1440, height: 900});
  const extra = [];
  const {command} = await connect(`ws://127.0.0.1:${devtools}/devtools/page/${targetId}`, message => {
    for (const listener of extra) listener(message);
    if (message.method === "Runtime.exceptionThrown") exceptions.push(`${name}: ${message.params.exceptionDetails.exception?.description ?? message.params.exceptionDetails.text}`);
    if (message.method === "Runtime.consoleAPICalled" && message.params.type === "error") { const text = message.params.args.map(arg => arg.value ?? arg.description ?? "").join(" "); if (/hydrat|did not match|unique "key"|Maximum update|validateDOMNesting|cannot be a (child|descendant)/i.test(text)) exceptions.push(`${name}: ${text.slice(0, 600)}`); }
    if (message.method === "Page.javascriptDialogOpening") void command("Page.handleJavaScriptDialog", {accept: true}).catch(() => {});
  });
  await command("Page.enable"); await command("Runtime.enable"); await command("Network.enable");
  const evaluate = async (expression, timeout) => {
    const result = await command("Runtime.evaluate", {expression, returnByValue: true, awaitPromise: true}, timeout);
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
    return result.result.value;
  };
  const waitFor = async (expression, description, seconds = 60) => {
    const until = Date.now() + seconds * 1000;
    while (Date.now() < until) { try { if (await evaluate(expression)) return; } catch { /* navigating */ } await pause(150); }
    const text = await evaluate("document.body?.innerText ?? ''").catch(() => "");
    await screenshot(`failed-${name}`).catch(() => {});
    throw new Error(`${name} timed out waiting for ${description}: ${text.slice(0, 1200)}\n--- browser ---\n${exceptions.slice(-5).join("\n").slice(0, 2500)}\n--- server ---\n${serverLog.slice(-2500)}\n--- livekit ---\n${liveLog.slice(-2500)}`);
  };
  const viewport = (width, height, mobile = false) => command("Emulation.setDeviceMetricsOverride", {width, height, deviceScaleFactor: 1, mobile});
  const load = async (path, ready) => { await command("Page.navigate", {url: origin + path}, 240000); await waitFor("document.readyState === 'complete'", `navigation to ${path}`, 240); if (ready) await waitFor(ready, `${path} content`, 240); };
  const screenshot = async label => { await pause(400); const image = await command("Page.captureScreenshot", {format: "png"}); writeFileSync(join(screens, `${label}.png`), Buffer.from(image.data, "base64")); };
  const click = async (label, scope = "document") => evaluate(`(()=>{const root=${scope};const e=[...root.querySelectorAll('button,a,[role=menuitem]')].find(e=>(e.getAttribute('aria-label')??'').startsWith(${JSON.stringify(label)})||e.textContent.trim().startsWith(${JSON.stringify(label)}));if(!e)throw Error('Missing control: '+${JSON.stringify(label)});if(e.disabled)throw Error('Disabled: '+${JSON.stringify(label)});e.click();})()`);
  const type = async (selector, value) => { await evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});if(!e)throw Error('Missing field: '+${JSON.stringify(selector)});const p=e instanceof HTMLTextAreaElement?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(p,'value').set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event('input',{bubbles:true}));})()`); await pause(100); };
  const api = (path, body, method = body === undefined ? "GET" : "POST", company = f.orgA) => evaluate(`(async()=>{const init={method:${JSON.stringify(method)}};if(init.method!=='GET'){const c=await (await fetch('/api/auth/csrf')).json();init.headers={'Content-Type':'application/json','X-CSRF-Token':c.csrfToken,'X-EstateOS-Organization':${JSON.stringify(company)}};init.body=${JSON.stringify(JSON.stringify(body ?? {}))};}const r=await fetch(${JSON.stringify(path)},init);return {status:r.status,body:await r.json().catch(()=>null)};})()`, 240000);
  const signIn = async uid => {
    await load("/api/auth/session");
    const token = await idToken(uid);
    assert.equal(await evaluate(`(async()=>{const c=await (await fetch('/api/auth/csrf')).json();return (await fetch('/api/auth/session',{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':c.csrfToken},body:JSON.stringify({idToken:${JSON.stringify(token)}})})).status;})()`, 240000), 200);
    await load("/onboarding/company?select=1", "[...document.querySelectorAll('button')].some(b=>b.textContent.includes('Open workspace')) || document.body.innerText.includes('Signed in as')");
    if (!await evaluate("[...document.querySelectorAll('button')].some(b=>b.textContent.includes('Open workspace'))")) return;
    await evaluate("(()=>{const s=document.querySelector('form select');if(s&&!s.value){const o=[...s.options].find(o=>o.value);Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(s,o.value);s.dispatchEvent(new Event('change',{bubbles:true}));}})()");
    await pause(300); await click("Open workspace");
    await waitFor("!location.pathname.startsWith('/onboarding')", "the selected workspace", 240);
  };
  await viewport(1440, 900);
  return {name, browserContextId, onEvent: listener => extra.push(listener), command, evaluate, waitFor, load, screenshot, click, type, api, signIn, viewport, theme: dark => command("Emulation.setEmulatedMedia", {features: [{name: "prefers-color-scheme", value: dark ? "dark" : "light"}]})};
}

const STAGE = "document.querySelector('[data-testid=call-stage]')";
/** Tiles whose video is really playing: frames arrived and time moves. */
const playing = count => `[...document.querySelectorAll('[data-testid=video-tile] video')].filter(v=>v.videoWidth>0&&v.currentTime>0&&!v.paused).length>=${count}`;
const statusOf = async id => (await sql("query ($id: UUID!) { videoCalls(where: {id: {eq: $id}}) {status startedAt endedAt} }", {id})).videoCalls[0];
const until = async (check, description, seconds) => { const end = Date.now() + seconds * 1000; while (Date.now() < end) { if (await check()) return; await pause(500); } throw new Error(`Timed out: ${description}\n${serverLog.slice(-2000)}\n${liveLog.slice(-2000)}`); };

let failure;
try {
  for (let attempt = 0; ; attempt++) {
    if (server.exitCode !== null) throw new Error("Next.js exited: " + serverLog);
    if (livekit && livekit.exitCode !== null) throw new Error("LiveKit exited: " + liveLog);
    try { if ((await fetch(origin + "/api/auth/csrf", {signal: AbortSignal.timeout(5000)})).ok) break; } catch { /* compiling */ }
    if (attempt > 300) throw new Error("Next.js did not start: " + serverLog);
    await pause(500);
  }
  let devtools, browserPath;
  for (let attempt = 0; attempt < 150 && !devtools; attempt++) { try { [devtools, browserPath] = readFileSync(join(profile, "DevToolsActivePort"), "utf8").trim().split("\n"); } catch { /* starting */ } if (!devtools) await pause(100); }
  const control = await connect(`ws://127.0.0.1:${devtools}${browserPath}`);
  const owner = await person(control, devtools, "owner");
  await owner.signIn("owner-a");

  if (unconfigured) {
    await owner.load("/video", "document.body.innerText.includes('Video calls are not set up yet')");
    assert.equal(await owner.evaluate("[...document.querySelectorAll('button')].filter(b=>/^(Start a call|Schedule)$/.test(b.textContent.trim())).every(b=>b.disabled)"), true);
    assert.equal((await owner.api("/api/video/calls", {requestId: randomUUID(), kind: "TEAM", title: "x"})).status, 503);
    await owner.screenshot("unconfigured");
    await owner.load(`/leads/${leadId}`, "document.querySelector('#video-calls')?.innerText.includes('not set up')");
    pass("without LiveKit the pages say so, starting is disabled and the server refuses to create a call");
  } else {
  if (part === "all" || part === "sound") {
    // ------------------------------------------------ how loud a call plays
    const talker = await person(control, devtools, "talker"), listener = await person(control, devtools, "listener");
    // The talker's microphone is a tone whose level the test sets.
    await talker.command("Page.addScriptToEvaluateOnNewDocument", {source: `(()=>{const real=navigator.mediaDevices?.getUserMedia.bind(navigator.mediaDevices);if(!real)return;let tone;navigator.mediaDevices.getUserMedia=async want=>{const stream=await real(want);if(!want?.audio)return stream;stream.getAudioTracks().forEach(t=>{t.stop();stream.removeTrack(t);});if(!tone){const c=new AudioContext(),o=c.createOscillator(),g=c.createGain();o.frequency.value=400;g.gain.value=0.03;o.connect(g);o.start();tone={c,g};window.__level=v=>{g.gain.value=v;};}const out=tone.c.createMediaStreamDestination();tone.g.connect(out);stream.addTrack(out.stream.getAudioTracks()[0]);return stream;};})()`});
    // On the listener's side, measure the sound as it arrives and as it goes to the speaker.
    await listener.command("Page.addScriptToEvaluateOnNewDocument", {source: `(()=>{const connect=AudioNode.prototype.connect,taps=new Map();window.__taps=taps;const tap=(node,key)=>{const a=node.context.createAnalyser();a.fftSize=16384;connect.call(node,a);taps.set(node.context,{...taps.get(node.context),[key]:a});};AudioNode.prototype.connect=function(to,...rest){if(to instanceof AudioDestinationNode)tap(this,'out');else if(this instanceof MediaStreamAudioSourceNode&&!(to instanceof AnalyserNode))tap(this,'in');return connect.call(this,to,...rest);};window.__sound=()=>{const pair=[...taps.values()].find(t=>t.in&&t.out);if(!pair)return null;const of=a=>{const d=new Float32Array(a.fftSize);a.getFloatTimeDomainData(d);let sum=0,peak=0;for(const v of d){sum+=v*v;peak=Math.max(peak,Math.abs(v));}return {db:10*Math.log10(sum/d.length+1e-12),peak};};return {in:of(pair.in),out:of(pair.out)};};})()`});
    await talker.signIn("owner-a"); await listener.signIn("agent-a");
    for (const action of ["join", "end"]) await owner.api(`/api/video/calls/${randomUUID()}/${action}`, {});
    await talker.load(`/video/${randomUUID()}`, "document.body.innerText.includes('was not found')");
    await talker.load("/video", "document.body.innerText.includes('Upcoming')");
    await talker.click("Start a call");
    await talker.waitFor("Boolean(document.querySelector('[role=dialog] [role=checkbox]'))", "the colleagues");
    await talker.evaluate("[...document.querySelectorAll('[role=dialog] [role=checkbox]')].find(e=>e.textContent.includes('agent-a')).click()");
    await talker.click("Start call");
    await talker.waitFor(`${STAGE}?.dataset.status==='connected'`, "the talker in the call", 240);
    await listener.waitFor("Boolean(document.querySelector('[data-testid=incoming-call]'))", "the ringing call");
    await listener.click("Answer");
    await listener.waitFor(`${STAGE}?.dataset.status==='connected'`, "the listener in the call", 240);
    await listener.waitFor("(window.__sound()?.in.db??-99)>-45", "the talker's voice", 40);
    const measure = async (label, level) => { if (level !== undefined) await talker.evaluate(`window.__level(${level})`); await pause(2500); const sound = await listener.evaluate("window.__sound()"); console.log(`  ${label}: arrives ${sound.in.db.toFixed(1)} dB, plays ${sound.out.db.toFixed(1)} dB, peak ${sound.out.peak.toFixed(2)}`); return sound; };
    const quiet = await measure("quiet voice", 0.03), loud = await measure("loud voice", 0.9);
    assert.ok(quiet.out.db - quiet.in.db > 12, "a quiet voice plays much louder than it arrived");
    assert.ok(loud.out.peak < 0.99, "a loud voice does not distort");
    assert.ok(loud.out.db - quiet.out.db < (loud.in.db - quiet.in.db) / 2, "quiet and loud people are closer together");
    assert.equal(await listener.evaluate("[...document.querySelectorAll('audio')].filter(a=>a.srcObject).every(a=>a.muted)"), true, "nothing plays twice");
    await listener.click("Camera and sound settings");
    const slide = async value => { await listener.type("#call-volume", String(value)); };
    await listener.waitFor("Boolean(document.querySelector('#call-volume'))", "the volume control");
    await talker.evaluate("window.__level(0.03)");
    await slide(200); const up = await measure("quiet voice at 200%");
    assert.ok(up.out.db - quiet.out.db > 3, "200% is louder");
    await listener.screenshot("call-volume");
    await slide(200); await talker.evaluate("window.__level(0.9)"); assert.ok((await measure("loud voice at 200%")).out.peak < 0.99, "200% does not distort");
    await slide(0); assert.ok((await measure("0%")).out.db < -80, "0% is silent");
    await slide(100);
    assert.equal(await listener.evaluate("localStorage.getItem('estateos.video.volume')"), "100");
    assert.equal(await listener.evaluate("[...document.querySelectorAll('button')].some(b=>b.textContent.includes('Turn on sound'))"), false);
    // A phone call or a locked screen suspends the sound; the next touch brings it back.
    await listener.evaluate("[...window.__taps].find(([,t])=>t.in&&t.out)[0].suspend()");
    await listener.waitFor("[...document.querySelectorAll('button')].some(b=>b.textContent.includes('Turn on sound'))", "the offer to turn sound on", 10);
    await listener.click("Turn on sound");
    await listener.waitFor("![...document.querySelectorAll('button')].some(b=>b.textContent.includes('Turn on sound'))", "the sound back", 10);
    await pause(1500); assert.ok((await listener.evaluate("window.__sound()")).out.db > -40);
    pass("a quiet voice plays much louder, a loud one does not distort, and each person sets their own volume");
    await owner.api(`/api/video/calls/${(await sql("query { videoCalls(where: {status: {eq: LIVE}}) {id} }", {})).videoCalls[0].id}/end`, {});
    await listener.waitFor(`!${STAGE}`, "the end");
  }
  if (part === "all" || part === "extras") {
    // ------------------------------------------------ client call from the search box, backgrounds, phone sharing
    const visitor = await person(control, devtools, "client");
    for (const action of ["join", "end"]) await owner.api(`/api/video/calls/${randomUUID()}/${action}`, {});
    await owner.load(`/video/${randomUUID()}`, "document.body.innerText.includes('was not found')");
    await owner.load("/video", "document.body.innerText.includes('Upcoming')");
    await owner.click("Start a call");
    await owner.waitFor("document.body.innerText.includes('New video call')", "the dialog");
    await owner.click("Client");
    await owner.waitFor("Boolean(document.querySelector('input[placeholder=\"Search by name or phone\"]'))", "the client search");
    await owner.type('input[placeholder="Search by name or phone"]', "Layla");
    await owner.waitFor("[...document.querySelectorAll('[aria-label=\"Search results\"] button')].some(b=>b.textContent.includes('Layla Haddad'))", "the lead in the results");
    await owner.click("Layla Haddad");
    await owner.click("Start call");
    await owner.waitFor(`${STAGE}?.dataset.status==='connected'`, "the client call from the search box", 90);
    await owner.waitFor("Boolean(document.querySelector('[data-testid=share-link]'))", "the client link in the call");
    await owner.waitFor(playing(1), "the host's camera");
    await owner.screenshot("client-link");
    const link = await owner.evaluate("document.querySelector('[data-testid=share-link] p.select-all').textContent");
    assert.match(link, /\/call\/[0-9a-f]{32}[\w-]{43}$/);
    pass("a client call for a lead picked in the search starts, and shows the link to send at once");

    await visitor.viewport(390, 844, true);
    await visitor.command("Emulation.setUserAgentOverride", {userAgent: "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36"});
    await visitor.load(new URL(link).pathname, "Boolean(document.querySelector('#guest-name'))");
    await visitor.type("#guest-name", "Layla Haddad");
    await visitor.waitFor("Boolean(document.querySelector('[aria-label=\"Your camera preview\"]'))", "the preview");
    // The test camera is a green picture with nobody in it, so with a background all of it is replaced.
    const green = selector => `(()=>{const v=document.querySelector(${JSON.stringify(selector)});if(!v||!v.videoWidth)return null;const c=document.createElement('canvas');c.width=32;c.height=18;const g=c.getContext('2d');g.drawImage(v,0,0,32,18);const d=g.getImageData(0,0,32,18).data;let n=0;for(let i=0;i<d.length;i+=4)if(d[i+1]>100&&d[i]<90&&d[i+2]<90)n++;return n/576;})()`;
    const preview = "[aria-label=\"Your camera preview\"]", remote = who => `[data-person^=${who}][data-source=camera] video`;
    await visitor.waitFor(`${green(preview)}>0.8`, "the plain camera", 30);
    await visitor.click("Reception");
    await visitor.waitFor(`${green(preview)}!==null&&${green(preview)}<0.2`, "the reception background in the preview", 60);
    await visitor.screenshot("guest-background");
    await visitor.click("Ask to join");
    await owner.waitFor("document.body.innerText.includes('Waiting to join')", "the client waiting");
    await owner.click("Let in");
    await owner.waitFor(playing(2), "the client's video", 60);
    await owner.waitFor(`${green(remote("guest"))}!==null&&${green(remote("guest"))}<0.2`, "the background as others see it", 30);
    pass("a background chosen before joining is in the picture others receive");

    await owner.click("Camera and sound settings");
    await owner.click("Meeting room");
    await visitor.waitFor(`${green(remote("member"))}<0.2`, "the host's office background on the client's phone", 60);
    await owner.screenshot("background-settings");
    await owner.click("Stop video"); await owner.waitFor("Boolean(document.querySelector('footer [aria-label=\"Start video\"]'))", "the camera off");
    await owner.click("Office lounge"); await pause(500);
    await owner.click("Start video");
    await visitor.waitFor(`${green(remote("member"))}!==null&&${green(remote("member"))}<0.2`, "the background after the camera was off", 60);
    const chosenAt = Date.now();
    await owner.waitFor("[...document.querySelectorAll('[aria-labelledby=video-background-label] button')].every(b=>!b.disabled)", "the background buttons to be ready again", 30);
    console.log(`  background buttons ready after ${Date.now() - chosenAt} ms`);
    await owner.click("Blur"); await pause(2000);
    await visitor.waitFor(`${green(remote("member"))}>0.5`, "the blurred camera", 30);
    await owner.screenshot("background-blur");
    await owner.click("None");
    await visitor.waitFor(`${green(remote("member"))}>0.8`, "the plain camera again", 30);
    pass("the background changes during a call, and survives switching the camera off and on");

    assert.equal(await visitor.evaluate("Boolean(document.querySelector('footer [aria-label=\"Share screen\"]'))"), false);
    await visitor.click("Share", "document.querySelector('footer')");
    await visitor.waitFor("document.body.innerText.includes('Share a photo')", "the phone sharing menu");
    await visitor.screenshot("phone-share");
    await visitor.evaluate("(async()=>{const c=document.createElement('canvas');c.width=800;c.height=600;const g=c.getContext('2d');g.fillStyle='#c02020';g.fillRect(0,0,800,600);const b=await new Promise(r=>c.toBlob(r,'image/png'));const d=new DataTransfer();d.items.add(new File([b],'plan.png',{type:'image/png'}));const i=document.querySelector('input[type=file]');i.files=d.files;i.dispatchEvent(new Event('change',{bubbles:true}));})()");
    await owner.waitFor("(()=>{const v=document.querySelector('[data-person^=guest][data-source=screen] video');if(!v||!v.videoWidth)return false;const c=document.createElement('canvas');c.width=c.height=1;const g=c.getContext('2d');g.drawImage(v,0,0,1,1);const d=g.getImageData(0,0,1,1).data;return d[0]>150&&d[1]<80;})()", "the client's photo", 40);
    await owner.screenshot("photo-shared");
    await visitor.evaluate("document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))"); await pause(300);
    await visitor.click("Stop sharing");
    await owner.waitFor("!document.querySelector('[data-source=screen]')", "the end of sharing");
    await visitor.click("Share", "document.querySelector('footer')");
    await visitor.waitFor("document.body.innerText.includes('Show with the back camera')", "the menu again");
    await visitor.click("Show with the back camera");
    await owner.waitFor(`${green(remote("guest"))}>0.8`, "the back camera, without the background", 40);
    pass("a phone shares a photo and the back camera instead of its screen");
    await owner.api(`/api/video/calls/${(await sql("query { videoCalls(where: {status: {eq: LIVE}}) {id} }", {})).videoCalls[0].id}/end`, {});
    await owner.waitFor(`!${STAGE}`, "the end");
  }
  if (part === "all" || part === "calls") {
    const agent = await person(control, devtools, "agent"), guest = await person(control, devtools, "guest");
    await agent.signIn("agent-a");
    // Compile the routes first: a ring lasts one minute, and the dev server's first build of a route can take most of it.
    const nowhere = `/api/video/calls/${randomUUID()}`;
    for (const action of ["join", "end", "moderate"]) await owner.api(`${nowhere}/${action}`, {});
    await owner.api(nowhere); await owner.api("/api/video/calls", {}); await owner.api("/api/communications/meetings/attendees");
    await owner.load(`/video/${randomUUID()}`, "document.body.innerText.includes('was not found')");
    await owner.load("/video", "document.body.innerText.includes('Past calls')");
    await owner.screenshot("home-empty");
    await agent.load("/workspace/dashboard", "Boolean(document.querySelector('main h1'))");

    // ------------------------------------------------ a team call
    await owner.click("Start a call");
    await owner.waitFor("Boolean(document.querySelector('[role=dialog] [role=checkbox]'))", "the colleagues");
    await owner.evaluate("[...document.querySelectorAll('[role=dialog] [role=checkbox]')].find(e=>e.textContent.includes('agent-a')).click()");
    await owner.screenshot("new-call");
    await owner.click("Start call");
    await owner.waitFor(`${STAGE}?.dataset.status==='connected'`, "the owner in the call", 240);
    const teamId = (await owner.api("/api/video/calls")).body.data.live[0].id;
    await agent.waitFor("Boolean(document.querySelector('[data-testid=incoming-call]'))", "the ringing call");
    await agent.screenshot("ringing");
    await agent.click("Answer");
    await agent.waitFor(`${STAGE}?.dataset.status==='connected'`, "the agent in the call", 240);
    await owner.waitFor(playing(2), "both cameras on the owner's screen");
    await agent.waitFor(playing(2), "both cameras on the agent's screen");
    assert.equal(await agent.evaluate("[...document.querySelectorAll('audio')].filter(a=>a.srcObject?.getAudioTracks().length===1).length"), 1, "the owner's sound reaches the agent");
    await owner.screenshot("team-call");
    pass("a team call rings the invited colleague, and both see and hear each other");

    await agent.click("Mute");
    await owner.waitFor("Boolean(document.querySelector('[data-testid=video-tile] [aria-label=\"Microphone off\"]'))", "the agent's muted sign");
    await agent.click("Stop video");
    await owner.waitFor("document.querySelectorAll('[data-testid=video-tile] video').length===1", "the agent's camera off");
    await agent.click("Start video");
    await owner.waitFor(playing(2), "the agent's camera back");
    await agent.click("Raise hand");
    await owner.waitFor("document.querySelector('[data-testid=call-stage]').innerText.includes('Hand raised')", "the raised hand");
    await agent.click("Chat");
    await agent.waitFor("Boolean(document.querySelector('[aria-label=Message]'))", "the chat");
    await agent.type("[aria-label=Message]", "<b>Floor plan</b> is ready");
    await agent.click("Send");
    await owner.waitFor("[...document.querySelectorAll('footer button')].some(b=>b.getAttribute('aria-label')==='Chat'&&b.textContent.includes('1'))", "the unread count");
    await owner.click("Chat");
    await owner.waitFor("document.querySelector('[role=log]')?.innerText.includes('<b>Floor plan</b> is ready')", "the message as plain text");
    await owner.screenshot("chat");
    pass("mute, camera, raised hand and chat reach the other person, and chat is shown as plain text");

    await owner.click("Minimise the call");
    await owner.waitFor("Boolean(document.querySelector('[data-testid=call-mini]'))", "the floating window");
    await owner.evaluate("[...document.querySelectorAll('a[href=\"/leads\"]')][0].click()");
    await owner.waitFor("location.pathname==='/leads'&&document.body.innerText.includes('Layla Haddad')", "the leads page", 240);
    await owner.waitFor(playing(1), "video in the floating window");
    assert.equal(await agent.evaluate("document.querySelectorAll('[data-testid=video-tile]').length"), 2, "the owner never left");
    await owner.screenshot("floating");
    await owner.click("Return to the call");
    await owner.waitFor(`${STAGE}?.dataset.status==='connected'&&${playing(2)}`, "the full call again");
    pass("the call continues in a floating window while the person opens other pages");

    for (const [who, uid] of [["a colleague who is not invited", "manager-a"], ["another company", "owner-b"]]) {
      await guest.signIn(uid);
      const company = uid === "owner-b" ? f.orgB : f.orgA;
      assert.equal((await guest.api(`/api/video/calls/${teamId}`)).status, 404, who);
      for (const action of ["join", "end"]) assert.ok([403, 404].includes((await guest.api(`/api/video/calls/${teamId}/${action}`, {}, "POST", company)).status), `${who}: ${action}`);
    }
    assert.equal((await agent.api(`/api/video/calls/${teamId}/end`, {})).status, 403, "a participant cannot end it for everyone");
    assert.equal((await agent.api(`/api/video/calls/${teamId}/moderate`, {identity: `member:${f.memberOwnerA}`, action: "MUTE"})).status, 403);
    pass("people outside the call get nothing, and a participant cannot end it or mute others");

    await owner.evaluate("document.querySelector('[aria-label=\"More ways to leave\"]').click()");
    await owner.waitFor("[...document.querySelectorAll('[role=menuitem]')].some(e=>e.textContent.includes('End call for everyone'))", "the leave menu");
    await owner.click("End call for everyone");
    await owner.waitFor("Boolean(document.querySelector('[role=alertdialog]'))", "the confirmation");
    await owner.click("End call", "document.querySelector('[role=alertdialog]')");
    await agent.waitFor(`!${STAGE}&&document.body.innerText.includes('The call has ended.')`, "the end of the call");
    assert.equal((await statusOf(teamId)).status, "ENDED");
    assert.equal((await agent.api(`/api/video/calls/${teamId}/join`, {})).status, 409, "an ended call cannot be joined");
    pass("the host ends the call for everyone");

    // ------------------------------------------------ a client call
    await owner.load(`/leads/${leadId}`, "[...document.querySelectorAll('#video-calls button')].some(b=>b.textContent.trim()==='Video call'&&!b.disabled)");
    await owner.click("Video call", "document.querySelector('#video-calls')");
    await owner.waitFor("Boolean(document.querySelector('[role=dialog] [role=switch]'))", "the client call dialog");
    await owner.click("Start call");
    await owner.waitFor(`${STAGE}?.dataset.status==='connected'`, "the owner in the client call");
    const clientId = (await owner.api("/api/video/calls")).body.data.live[0].id;
    const {link} = (await owner.api(`/api/video/calls/${clientId}`)).body.data, path = new URL(link).pathname, key = path.split("/")[2];
    const visitor = await person(control, devtools, "visitor");
    await visitor.load(path, "document.body.innerText.includes('Call with Layla Haddad')");
    assert.equal(await visitor.evaluate("document.cookie"), "");
    await visitor.viewport(390, 844, true);
    await visitor.type("#guest-name", "Layla Haddad");
    await visitor.waitFor("Boolean(document.querySelector('[aria-label=\"Your camera preview\"]'))||[...document.querySelectorAll('button')].some(b=>b.textContent.includes('Check camera'))", "the camera check");
    await visitor.screenshot("guest-setup-mobile");
    await visitor.click("Ask to join");
    await visitor.waitFor("document.body.innerText.includes('will let you in soon')", "the waiting room", 120);
    await owner.waitFor("Boolean(document.querySelector('[data-testid=waiting-card]'))", "the waiting guest", 20);
    await owner.screenshot("guest-waiting");
    const guestRow = (await sql("query ($id: UUID!) { videoCallGuests(where: {callId: {eq: $id}}) {id status} }", {id: clientId})).videoCallGuests[0];
    assert.equal(guestRow.status, "WAITING");
    const state = async (token, k = key) => (await fetch(`${origin}/api/public/video-calls/${k}/guests/${guestRow.id}`, {headers: {Origin: origin, "Sec-Fetch-Site": "same-origin", ...(token ? {"X-Guest-Token": token} : {})}})).status;
    assert.equal(await state(null), 404); assert.equal(await state("A".repeat(43)), 404);
    assert.equal((await fetch(`${origin}/api/public/video-calls/${key.slice(0, 32)}${"A".repeat(43)}/guests`, {method: "POST", headers: {Origin: origin, "Sec-Fetch-Site": "same-origin", "Content-Type": "application/json"}, body: JSON.stringify({name: "Intruder"})})).status, 404, "a forged link");
    assert.equal((await fetch(`${origin}/api/video/webhook`, {method: "POST", headers: {"Content-Type": "application/webhook+json", Authorization: "forged"}, body: JSON.stringify({event: "room_finished", room: {name: `estateos-${clientId}`}})})).status, 401, "a forged webhook");
    assert.equal((await statusOf(clientId)).status, "LIVE");
    await owner.click("Let in");
    await visitor.waitFor(`${STAGE}?.dataset.status==='connected'&&${playing(2)}`, "the client in the call", 120);
    await owner.waitFor(playing(2), "the client on the owner's screen");
    await visitor.screenshot("guest-call-mobile");
    assert.equal(await visitor.evaluate("[...document.querySelectorAll('button')].some(b=>/invite people|more ways to leave|minimise/i.test((b.getAttribute('aria-label')??'')+b.textContent))"), false, "a guest has no staff controls");
    pass("a client joins from the link with no account, waits, is let in, and forged links, tokens and webhooks are refused");

    await owner.click("People");
    await owner.waitFor("Boolean(document.querySelector('[aria-label=\"Options for Layla Haddad\"]'))", "the client in the people list");
    await owner.screenshot("people");
    const options = async label => { await owner.evaluate("document.querySelector('[aria-label=\"Options for Layla Haddad\"]').click()"); await owner.waitFor(`[...document.querySelectorAll('[role=menuitem]')].some(e=>e.textContent.trim()===${JSON.stringify(label)})`, label); await owner.evaluate(`[...document.querySelectorAll('[role=menuitem]')].find(e=>e.textContent.trim()===${JSON.stringify(label)}).click()`); };
    await options("Mute");
    await visitor.waitFor("Boolean(document.querySelector('footer [aria-label=Unmute]'))", "the client muted by the host");
    await until(async () => (await sql("query ($id: UUID!) { videoCallGuests(where: {callId: {eq: $id}}) {joinedAt} }", {id: clientId})).videoCallGuests[0].joinedAt, "the signed webhook records when the client joined", 15);
    await options("Remove from call");
    await visitor.waitFor("document.body.innerText.includes('You were removed from the call')", "the removal");
    assert.equal((await sql("query ($id: UUID!) { videoCallGuests(where: {callId: {eq: $id}}) {status} }", {id: clientId})).videoCallGuests[0].status, "REMOVED");
    pass("the host mutes and removes a client, and LiveKit's signed webhooks record who joined");

    const replaced = (await owner.api(`/api/video/calls/${clientId}/link`, {guestAccess: true, waitingRoom: true, replace: true})).body.data.link;
    assert.notEqual(replaced, link);
    await visitor.load(path, "document.body.innerText.includes('This link is not valid')");
    await owner.click("Leave");
    await owner.waitFor(`!${STAGE}`, "leaving");
    const left = Date.now();
    pass("a replaced link stops working");

    // ------------------------------------------------ a planned call
    await owner.load("/video", "document.body.innerText.includes('Happening now')||document.body.innerText.includes('Past calls')");
    const planned = await owner.api("/api/video/calls", {requestId: randomUUID(), kind: "CLIENT", title: "Marina Heights walkthrough", leadId, startsAt: new Date(Date.now() + 3_600_000).toISOString(), durationMinutes: 30, agenda: "Floor plans\nPayment plan", inviteeIds: [f.memberAgentA], waitingRoom: false});
    assert.equal(planned.status, 201, JSON.stringify(planned.body));
    const plannedId = planned.body.data.id, plannedView = (await owner.api(`/api/video/calls/${plannedId}`)).body.data;
    assert.equal((await agent.api("/api/video/ringing")).body.data.length, 0, "a planned call does not ring");
    await visitor.load(new URL(plannedView.link).pathname, "document.body.innerText.includes('Marina Heights walkthrough')");
    await visitor.type("#guest-name", "Layla Haddad");
    await visitor.click("Join the call");
    await visitor.waitFor("document.body.innerText.includes('has not started yet')", "the early client");
    await visitor.screenshot("guest-early-mobile");
    for (const [label, dark] of [["light", false], ["dark", true]]) { await owner.theme(dark); await owner.load(`/video/${plannedId}`, "document.body.innerText.includes('Payment plan')"); await owner.screenshot(`call-page-${label}`); await owner.load("/video", "document.body.innerText.includes('Marina Heights walkthrough')"); await owner.screenshot(`home-${label}`); }
    await owner.viewport(390, 844, true);
    await owner.screenshot("home-mobile");
    await owner.load(`/video/${plannedId}`, "[...document.querySelectorAll('button')].some(b=>b.textContent.trim()==='Start the call')");
    await owner.screenshot("call-page-mobile");
    assert.equal(await owner.evaluate("[...document.querySelectorAll('main *')].some(e=>e.getBoundingClientRect().right>innerWidth+1&&e.getBoundingClientRect().width>0)"), false, "the call page fits a phone");
    await owner.click("Start the call");
    await visitor.waitFor(`${STAGE}?.dataset.status==='connected'&&${playing(2)}`, "the client joining when the host starts", 60);
    await owner.screenshot("call-mobile");
    await visitor.click("Leave");
    await visitor.waitFor("document.body.innerText.includes('You left the call')", "leaving as a client");
    await visitor.click("Join again");
    await visitor.waitFor(`${STAGE}?.dataset.status==='connected'&&${playing(2)}`, "joining again", 60);
    pass("a planned call waits for the host, and a client can leave and come back");

    await until(async () => (await statusOf(clientId)).status === "ENDED", "the empty call to end by itself", 100 - Math.round((Date.now() - left) / 1000) + 20);
    await visitor.click("Leave"); await owner.click("Leave");
    await until(async () => (await statusOf(plannedId)).status === "SCHEDULED", "the planned call to wait for its time again", 100);
    pass("an empty call ends by itself, and a planned one left early waits for its time again");
  }
  if (part === "all" || part === "ring") {
    // ------------------------------------------------ the ringtone: heard, also in a background tab, and one alert per call
    const callee = await person(control, devtools, "callee");
    // Measure what goes to the speaker, and let the test put the tab in the background.
    await callee.command("Page.addScriptToEvaluateOnNewDocument", {source: `(()=>{const connect=AudioNode.prototype.connect,taps=[];AudioNode.prototype.connect=function(to,...rest){if(to instanceof AudioDestinationNode){const a=this.context.createAnalyser();a.fftSize=32768;connect.call(this,a);taps.push(a);}return connect.call(this,to,...rest);};window.__peak=()=>{let peak=0;for(const a of taps){if(a.context.state!=='running')continue;const d=new Float32Array(a.fftSize);a.getFloatTimeDomainData(d);for(const v of d)peak=Math.max(peak,Math.abs(v));}return peak;};window.__hidden=false;Object.defineProperty(document,'visibilityState',{get:()=>window.__hidden?'hidden':'visible'});window.__first=new AudioContext().state;})()`});
    await callee.signIn("agent-a"); await callee.load("/video", "Boolean(document.querySelector('[data-testid=notification-bell]'))");
    console.log("  a new audio context starts as:", await callee.evaluate("window.__first"));
    await callee.waitFor("performance.getEntriesByType('resource').some(e=>e.name.includes('/notifications?'))", "the first notification check");
    await pause(1500);
    const ring = async title => { const made = await owner.api("/api/video/calls", {requestId: randomUUID(), kind: "TEAM", title, inviteeIds: [f.memberAgentA]}); assert.ok(made.status < 300, JSON.stringify(made.body)); return made.body.data.id; };
    const loudest = async () => { let peak = 0; for (let turn = 0; turn < 14; turn++) { peak = Math.max(peak, await callee.evaluate("window.__peak()")); await pause(250); } return peak; };
    const ringing = "Boolean(document.querySelector('[data-testid=incoming-call]'))";
    const firstCall = await ring("Ring in front");
    await callee.waitFor(ringing, "the ringing card", 20);
    if (part === "ring") {
      // Chrome's own rule applies in this part: a page is silent until its first real click.
      await callee.waitFor(`${ringing}&&document.querySelector('[data-testid=incoming-call]').innerText.includes('Tap or click anywhere')`, "the hint that sound is blocked", 10);
      assert.ok(await loudest() < 0.01, "the browser keeps the page silent");
      for (const type of ["mousePressed", "mouseReleased"]) await callee.command("Input.dispatchMouseEvent", {type, x: 700, y: 500, button: "left", clickCount: 1});
      await callee.waitFor("window.__peak()>0.3", "the ring after the first click", 10);
      await callee.waitFor("!document.querySelector('[data-testid=incoming-call]').innerText.includes('Tap or click anywhere')", "the hint to go", 5);
    }
    const front = await loudest();
    assert.ok(front > 0.5, `the ringtone is loud (${front})`);
    assert.match(await callee.evaluate("document.title"), /is calling/);
    await callee.evaluate("window.dispatchEvent(new Event('focus'))");
    await callee.waitFor("Boolean(document.querySelector('[data-testid=notification-count]'))", "the bell's count", 20); await pause(800);
    assert.equal(await callee.evaluate("[...document.querySelectorAll('[data-sonner-toast]')].some(t=>t.textContent.includes('Video call now'))"), false, "no second alert for the same call");
    await callee.viewport(390, 740, true); await pause(400); await callee.screenshot("ring-phone"); await callee.viewport(1280, 800, false);
    await callee.click("Decline"); await callee.waitFor(`!${ringing}`, "the card gone", 10); await pause(1200);
    assert.ok(await callee.evaluate("window.__peak()") < 0.01, "declining stops the ringtone");
    assert.doesNotMatch(await callee.evaluate("document.title"), /is calling/);
    await owner.api(`/api/video/calls/${firstCall}/end`, {});
    await callee.evaluate("window.__hidden=true;document.dispatchEvent(new Event('visibilitychange'))");
    const secondCall = await ring("Ring in the background");
    await callee.waitFor(ringing, "the ring in a background tab", 25);
    const behind = await loudest();
    assert.ok(behind > 0.5, `it rings in a background tab (${behind})`);
    await owner.api(`/api/video/calls/${secondCall}/end`, {});
    await callee.waitFor(`!${ringing}`, "the ring to stop when the caller hangs up", 25); await pause(1200);
    assert.ok(await callee.evaluate("window.__peak()") < 0.01, "the caller hanging up stops the ringtone");
    pass(`a call rings aloud in front (${front.toFixed(2)}) and in a background tab (${behind.toFixed(2)}), with one alert, and stops when declined or hung up`);
  }
  if (part === "all" || part === "push") {
    // ------------------------------------------------ push: turning alerts on, and what the push worker shows for a real message
    const phone = await person(control, devtools, "push-phone");
    // Google's push and registration services are replaced: nothing leaves this computer.
    await phone.command("Page.addScriptToEvaluateOnNewDocument", {source: `(()=>{const real=window.fetch;window.__google=[];window.fetch=(input,init)=>{const url=String(input?.url??input);if(!/googleapis\\.com/.test(url))return real(input,init);window.__google.push(url);const body=url.includes('installations')?{name:'projects/x/installations/y',fid:'cccccccccccccccccccccc',refreshToken:'refresh',authToken:{token:'a.b.c',expiresIn:'604800s'}}:{token:'e2e-push-token:APA91b-0123456789_abcdefghij'};return Promise.resolve(new Response(JSON.stringify(body),{status:200,headers:{'Content-Type':'application/json'}}));};
      const key=n=>crypto.getRandomValues(new Uint8Array(n)).buffer,made={endpoint:'https://fcm.googleapis.com/fcm/send/e2e',options:{},getKey:n=>key(n==='auth'?16:65),unsubscribe:async()=>true,toJSON(){return {endpoint:this.endpoint};}};PushManager.prototype.subscribe=async()=>made;PushManager.prototype.getSubscription=async()=>made;
      window.__hidden=sessionStorage.getItem('hidden')==='1';Object.defineProperty(document,'visibilityState',{get:()=>window.__hidden?'hidden':'visible'});})()`});
    await control.command("Browser.grantPermissions", {origin, browserContextId: phone.browserContextId, permissions: ["notifications"]});
    await phone.signIn("agent-a");
    const alerts = "document.querySelector('main [data-testid=call-alerts]')";
    await phone.viewport(390, 740, true);
    await phone.load("/video", `${alerts}?.dataset.state==='off'`);
    assert.deepEqual(await phone.evaluate("[...document.querySelectorAll('link[rel=manifest],link[rel=apple-touch-icon]')].map(e=>e.rel+' '+new URL(e.href).pathname).sort()"), ["apple-touch-icon /app-icons/apple-touch-icon.png", "manifest /estateos.webmanifest"]);
    assert.equal(await phone.evaluate("(async()=>{const m=await (await fetch('/estateos.webmanifest')).json();const ok=await Promise.all(m.icons.map(async i=>(await fetch(i.src)).ok));return m.display==='standalone'&&ok.every(Boolean);})()"), true, "the app can be installed");
    await phone.screenshot("push-off");
    await phone.click("Turn on", alerts);
    await phone.waitFor(`${alerts}?.dataset.state==='on'`, "alerts to be on", 60);
    await phone.screenshot("push-on");
    const devices = async () => (await sql("query { webPushDevices { membershipId token } }")).webPushDevices;
    const same = (a, b) => a.replaceAll("-", "") === b.replaceAll("-", "");
    let [device, ...more] = await devices();
    assert.equal(more.length, 0); assert.ok(same(device.membershipId, f.memberAgentA));
    await phone.load("/leads", "Boolean(document.querySelector('[data-testid=notification-bell]'))"); await pause(2500);
    assert.equal((await devices()).length, 1, "another visit renews the same row");

    // The push worker, with a message as FCM delivers it.
    let registrationId;
    phone.onEvent(message => { if (message.method === "ServiceWorker.workerRegistrationUpdated") registrationId = message.params.registrations.find(item => item.scopeURL === `${origin}/`)?.registrationId ?? registrationId; });
    await phone.command("ServiceWorker.enable"); await until(() => registrationId, "the push worker's registration", 15);
    const made = await owner.api("/api/video/calls", {requestId: randomUUID(), kind: "TEAM", title: "Secret client name", inviteeIds: [f.memberAgentA]}); assert.ok(made.status < 300, JSON.stringify(made.body));
    const callId = made.body.data.id, push = () => phone.command("ServiceWorker.deliverPushMessage", {origin, registrationId, data: JSON.stringify({data: {kind: "call", callId, organizationId: f.orgA, from: "Local owner-a", ringUntil: new Date(Date.now() + 60_000).toISOString()}, priority: "high"})});
    const titles = "navigator.serviceWorker.getRegistration('/').then(r=>r.getNotifications()).then(l=>l.map(n=>n.title))";
    await push(); await phone.waitFor("Boolean(document.querySelector('[data-testid=incoming-call]'))", "the card at once", 6); await pause(1800);
    assert.deepEqual(await phone.evaluate(titles), [], "EstateOS on the screen rings itself, without a second alert");
    // A page without the EstateOS shell stands for a locked phone: nothing answers the push worker.
    await phone.load("/privacy"); await push();
    await phone.waitFor(`${titles}.then(l=>l.length===1&&l[0]==='Local owner-a is calling')`, "the alert", 15);
    await pause(6500); assert.deepEqual(await phone.evaluate(titles), ["Local owner-a is calling"], "it keeps ringing");
    await owner.api(`/api/video/calls/${callId}/end`, {});
    await phone.waitFor(`${titles}.then(l=>l.length===0)`, "the alert to go when the caller hangs up", 15);
    // Signing out forgets the device.
    await phone.load("/video", `${alerts}?.dataset.state==='on'`); await until(async () => (await devices()).length === 1, "the device", 20);
    assert.equal((await phone.api("/api/auth/logout", {})).status, 200);
    assert.equal((await devices()).length, 0, "a signed-out device is no longer called");
    pass("a device turns call alerts on, a push alerts it until the caller hangs up, an open EstateOS shows one alert, and signing out stops it");
  }
  if (part === "all" || part === "mobile") {
    // ------------------------------------------------ phones: nothing scrolls sideways; pages of past calls; the link card
    const wide = "Q3-portfolio-review-with-Al-Marjan-Island-and-Jumeirah-Village-Circle-investors-" + "x".repeat(60), day = 86400_000;
    const old = Array.from({length: 45}, (_, index) => ({organizationId: f.orgA, id: randomUUID(), kind: index % 2 ? "TEAM" : "CLIENT", title: index === 3 ? wide : `Past call ${index + 1}`, hostMembershipId: f.memberOwnerA, status: index === 5 ? "CANCELLED" : "ENDED", scheduled: true, startsAt: new Date(Date.now() - (index + 1) * day).toISOString(), startedAt: new Date(Date.now() - (index + 1) * day).toISOString(), endedAt: new Date(Date.now() - (index + 1) * day + 1500_000).toISOString(), createdByUid: "owner-a"}));
    await sql("mutation ($rows: [VideoCall_Data!]!) { videoCall_insertMany(data: $rows) }", {rows: old});
    const planned = randomUUID(), contactId = randomUUID();
    await sql("mutation ($rows: [VideoCall_Data!]!) { videoCall_insertMany(data: $rows) }", {rows: [{organizationId: f.orgA, id: planned, kind: "CLIENT", title: wide, hostMembershipId: f.memberOwnerA, leadId, status: "SCHEDULED", scheduled: true, startsAt: new Date(Date.now() + day).toISOString(), agenda: `https://example.test/${"a".repeat(140)}`, guestAccess: true, createdByUid: "owner-a"}]});
    await sql(`mutation ($org: UUID!, $id: UUID!) { contact_insert(data: {organizationId: $org, id: $id, fullName: "Layla Haddad", createdByUid: "owner-a"}) }`, {org: f.orgA, id: contactId});

    const problems = [];
    /** Every way a page can move sideways: the page itself, a scrolling box inside it, or something past the edge. Strips of tabs that are meant to be swiped hide their scrollbar and are left out. */
    const sideways = `(()=>{const w=innerWidth,bad=[],name=e=>e.tagName.toLowerCase()+(e.id?'#'+e.id:'')+' "'+(e.getAttribute('aria-label')||e.textContent||'').trim().slice(0,40)+'" ['+String(e.className?.baseVal??e.className).slice(0,90)+']';
      if(document.scrollingElement.scrollWidth>w)bad.push('page is '+document.scrollingElement.scrollWidth+' wide');
      for(const e of document.querySelectorAll('body *')){const r=e.getBoundingClientRect(),s=getComputedStyle(e);if(!r.width||!r.height||s.visibility==='hidden')continue;
        if(/auto|scroll/.test(s.overflowX)&&e.scrollWidth>e.clientWidth+1&&!e.closest('.no-scrollbar')&&s.scrollbarWidth!=='none')bad.push('scrolls: '+name(e)+' '+e.scrollWidth+'>'+e.clientWidth);
        if((r.right>w+1||r.left<-1)&&!e.closest('svg')){let p=e.parentElement,clipped=false;while(p){if(getComputedStyle(p).overflowX!=='visible'&&p!==document.body&&p!==document.documentElement){clipped=true;break;}p=p.parentElement;}if(!clipped)bad.push('past the edge: '+name(e)+' '+Math.round(r.left)+'..'+Math.round(r.right));}}
      return bad.slice(0,6);})()`;
    const audit = async (who, label, shot) => {
      for (const width of [320, 360, 390]) { await who.viewport(width, 740, true); await pause(350); for (const problem of await who.evaluate(sideways)) problems.push(`${label} at ${width}px: ${problem}`); }
      if (shot) await who.screenshot(`mobile-${shot}`);
    };
    const escape = async who => { await who.command("Input.dispatchKeyEvent", {type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27}); await who.command("Input.dispatchKeyEvent", {type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27}); await who.waitFor("!document.querySelector('[role=dialog][data-slot=dialog-content]')", "the pop-up closed", 10); };
    const phone = await person(control, devtools, "phone");
    await phone.command("Emulation.setUserAgentOverride", {userAgent: "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36"});
    await phone.signIn("owner-a"); await phone.viewport(390, 740, true);

    const rows = "[...document.querySelectorAll('nav[aria-label=\"Past calls pages\"]')].flatMap(n=>[...n.closest('section').querySelectorAll('[data-testid=video-row]')]).map(a=>a.getAttribute('href'))";
    await phone.load("/video", "Boolean(document.querySelector('nav[aria-label=\"Past calls pages\"]'))");
    await audit(phone, "video calls page", "home");
    const first = await phone.evaluate(rows);
    assert.equal(first.length, 20);
    assert.ok(await phone.evaluate("document.body.innerText.includes('Calls 1–20')"));
    assert.equal(await phone.evaluate("document.querySelector('[aria-label=\"Previous page\"]').disabled"), true);
    await phone.click("Next page");
    await phone.waitFor("document.body.innerText.includes('Calls 21–40')", "the second page", 30);
    const second = await phone.evaluate(rows);
    assert.equal(await phone.evaluate("location.search"), "?page=2");
    await phone.evaluate("document.querySelector('nav[aria-label=\"Past calls pages\"]').scrollIntoView({block:'center'})"); await phone.screenshot("mobile-pages");
    await phone.click("Next page");
    await phone.waitFor("document.body.innerText.includes('Calls 41–')&&Boolean(document.querySelector('[aria-label=\"First page\"]'))", "the last page", 30);
    const third = await phone.evaluate(rows);
    assert.equal(await phone.evaluate("document.querySelector('[aria-label=\"Next page\"]').disabled"), true);
    const seen = [...first, ...second, ...third];
    assert.equal(new Set(seen).size, seen.length, "no call is on two pages");
    assert.ok(old.every(call => seen.includes(`/video/${call.id}`)), "every past call is on a page");
    await phone.evaluate("history.back()");
    await phone.waitFor("document.body.innerText.includes('Calls 21–40')", "going back a page", 30);
    await phone.load("/video?page=3", "document.body.innerText.includes('Calls 41–')");
    pass("past calls come 20 to a page, each call once, and the address keeps the page");

    await phone.load("/video", "[...document.querySelectorAll('button')].some(b=>b.textContent.trim()==='Start a call'&&!b.disabled)");
    await phone.click("Start a call"); await phone.waitFor("Boolean(document.querySelector('[role=dialog] [role=checkbox]'))", "the pop-up");
    await audit(phone, "team call pop-up", "popup-team");
    await phone.click("Client", "document.querySelector('[role=dialog]')"); await phone.type('input[placeholder="Search by name or phone"]', "Layla"); await phone.waitFor("Boolean(document.querySelector('[aria-label=\"Search results\"] button'))", "results");
    await audit(phone, "client search pop-up");
    await phone.click("Schedule", "document.querySelector('[role=dialog]')"); await phone.waitFor("Boolean(document.querySelector('[role=dialog] input[type=datetime-local]'))", "the date");
    await audit(phone, "schedule pop-up", "popup-schedule");
    assert.equal(await phone.evaluate("[...document.querySelectorAll('[role=dialog] input:not([type=checkbox]),[role=dialog] select,[role=dialog] textarea')].filter(e=>e.getBoundingClientRect().width>1&&parseFloat(getComputedStyle(e).fontSize)<16).length"), 0, "fields are 16px, so an iPhone does not zoom in on them");
    assert.equal(await phone.evaluate("(()=>{const r=[...document.querySelectorAll('[role=dialog] button')].find(b=>b.textContent.trim()==='Schedule call').getBoundingClientRect();return r.bottom<=innerHeight&&r.top>0;})()"), true, "the action is always in view");
    await escape(phone);
    await phone.load(`/video/${planned}`, "[...document.querySelectorAll('button')].some(b=>b.textContent.trim()==='Edit')&&Boolean(document.querySelector('[data-testid=client-link]'))");
    await audit(phone, "planned call page", "call-page");
    await phone.click("Edit"); await phone.waitFor("Boolean(document.querySelector('[role=dialog] input[type=datetime-local]'))", "the edit pop-up"); await audit(phone, "edit pop-up"); await escape(phone);
    await phone.click("Cancel call"); await phone.waitFor("document.body.innerText.includes('Cancel this video call?')", "the question"); await audit(phone, "cancel pop-up"); await escape(phone);
    await phone.load(`/video/${old[3].id}`, "document.body.innerText.includes('Save notes')"); await audit(phone, "past call page");
    await phone.load(`/leads/${leadId}`, "Boolean(document.querySelector('#video-calls [data-testid=video-row]'))"); await audit(phone, "lead page", "lead");
    await phone.load(`/contacts/${contactId}`, "Boolean(document.querySelector('#video-calls'))"); await audit(phone, "contact page");

    await phone.load(`/video/${planned}`, "[...document.querySelectorAll('button')].some(b=>b.textContent.trim()==='Start the call'&&!b.disabled)");
    await phone.click("Start the call");
    await phone.waitFor(`${STAGE}?.dataset.status==='connected'&&Boolean(document.querySelector('[data-testid=share-link]'))`, "the call and its link", 120);
    await audit(phone, "call with the link", "call-link");
    await phone.click("Minimise the client link");
    await phone.waitFor("!document.querySelector('[data-testid=share-link]')&&Boolean(document.querySelector('[data-testid=share-link-small]'))", "the small link", 10);
    await audit(phone, "call with the small link", "call-link-small");
    await phone.click("Minimise the call"); await phone.waitFor("Boolean(document.querySelector('[data-testid=call-mini]'))", "the floating call"); await audit(phone, "floating call");
    await phone.click("Return to the call"); await phone.waitFor("Boolean(document.querySelector('[data-testid=share-link-small]'))", "the link is still small", 10);
    await phone.click("Maximise the client link"); await phone.waitFor("Boolean(document.querySelector('[data-testid=share-link]'))", "the full link", 10);
    for (const panel of ["People", "Chat", "Camera and sound settings"]) { await phone.click(panel); await phone.waitFor("Boolean(document.querySelector('aside'))", panel, 10); await audit(phone, `${panel} panel`, panel.split(" ")[0].toLowerCase()); await phone.click("Close panel"); }
    const link = (await phone.api(`/api/video/calls/${planned}`)).body.data.link, client = await person(control, devtools, "mobile-client");
    await client.viewport(390, 740, true); await client.load(new URL(link).pathname, "Boolean(document.querySelector('#guest-name'))"); await audit(client, "client page", "client");
    await client.type("#guest-name", "Maximiliana-Alexandrina Featherstonehaugh-Cholmondeley"); await client.click("Ask to join");
    await phone.waitFor("Boolean(document.querySelector('[data-testid=waiting-card]'))", "the waiting client", 30); await audit(phone, "waiting card", "waiting");
    await phone.click("Let in"); await phone.waitFor(playing(2), "the client's video", 60); await audit(phone, "call with two people", "call-two"); await audit(client, "the client's call");
    await phone.click("More ways to leave"); await phone.waitFor("document.body.innerText.includes('End call for everyone')", "the menu"); await phone.click("End call for everyone"); await phone.waitFor("Boolean(document.querySelector('[role=alertdialog]'))", "the question"); await audit(phone, "end pop-up");
    await phone.click("End call", "document.querySelector('[role=alertdialog]')"); await phone.waitFor(`!${STAGE}`, "the end");
    assert.deepEqual(problems, [], "nothing scrolls sideways on a phone");
    pass("on phones no video page, pop-up or panel scrolls sideways, and the client link can be minimised and maximised");
  }
  }
  assert.deepEqual(exceptions.filter(message => !/ResizeObserver/.test(message)), [], "no uncaught browser errors");
  console.log(`\n${checks} video call end-to-end checks passed.`);
} catch (error) { failure = error; } finally {
  stop(browser); stop(server); stop(livekit);
  await deleteApp(authApp).catch(() => {}); for (const app of sqlApps) await deleteApp(app).catch(() => {});
}
if (failure) { console.error(failure); process.exit(1); }
process.exit(0);
