"use strict";

// Runs the app the way Zapier does, against a small local server that answers like the EstateOS API.
// It does not replace a test with a live Zapier account.
const assert = require("node:assert/strict");
const { createServer } = require("node:http");
const { after, before, beforeEach, describe, it } = require("node:test");
const zapier = require("zapier-platform-core");
const { validateAppDefinition } = require("zapier-platform-schema");
const App = require("../index");
const samples = require("../lib/samples");

const appTester = zapier.createAppTester(App);
const authData = { apiKey: "eos_test-only" };
let server, seen, answer;

before(async () => {
  server = createServer((request, response) => {
    let body = "";
    request.on("data", chunk => { body += chunk; });
    request.on("end", () => {
      const address = new URL(request.url, "http://127.0.0.1");
      const call = { method: request.method, path: address.pathname, query: Object.fromEntries(address.searchParams), headers: request.headers, body: body ? JSON.parse(body) : null };
      seen.push(call);
      const { status = 200, headers = {}, body: result } = answer(call);
      response.writeHead(status, { "Content-Type": "application/json", ...headers }).end(JSON.stringify(result));
    });
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  process.env.ESTATEOS_URL = `http://127.0.0.1:${server.address().port}`;
});
after(() => new Promise(resolve => server.close(resolve)));
beforeEach(() => { seen = []; answer = () => ({ body: { data: [] } }); });

describe("EstateOS for Zapier", () => {
  it("is a valid Zapier app definition", () => {
    // Zapier checks the definition after replacing functions, as this does.
    const plain = JSON.parse(JSON.stringify(App, (key, value) => typeof value === "function" ? "$func$2$f$" : value));
    assert.deepEqual(validateAppDefinition(plain).errors.map(error => error.stack), []);
  });

  it("checks the key when connecting, and shows the company's name", async () => {
    answer = () => ({ body: { data: { company: { id: "c1", name: "Example Realty" }, key: { name: "Zapier", permissions: [] } } } });
    assert.deepEqual(await appTester(App.authentication.test, { authData }), { companyName: "Example Realty", keyName: "Zapier" });
    assert.equal(seen[0].path, "/api/v1/me"); assert.equal(seen[0].headers.authorization, "Bearer eos_test-only");
  });

  it("shows EstateOS's own explanation of a refusal", async () => {
    answer = () => ({ status: 401, body: { error: { code: "INVALID_API_KEY", message: "This API key was revoked." } } });
    await assert.rejects(() => appTester(App.authentication.test, { authData }), /This API key was revoked\./);
    answer = () => ({ status: 429, headers: { "Retry-After": "7" }, body: { error: { code: "RATE_LIMITED", message: "Too many requests." } } });
    await assert.rejects(() => appTester(App.authentication.test, { authData }), error => error.name === "ThrottledError" && JSON.parse(error.message).delay === 7);
  });

  it("subscribes, receives and unsubscribes", async () => {
    const { operation } = App.triggers.lead_status_changed;
    answer = () => ({ status: 201, body: { data: { id: "w1", url: "https://hooks.zapier.com/x", event: "lead.status_changed", secret: "whsec_test" } } });
    const subscribeData = await appTester(operation.performSubscribe, { authData, targetUrl: "https://hooks.zapier.com/x" });
    assert.equal(subscribeData.id, "w1");
    assert.deepEqual(seen[0].body, { url: "https://hooks.zapier.com/x", event: "lead.status_changed", name: "Zapier: Lead Status Changed" });

    const message = { id: "e1", type: "lead.status_changed", createdAt: "2026-12-26T08:00:00Z", change: { previousStatus: "NEW", status: "WON" }, data: { lead: { ...samples.lead, status: "WON" } } };
    const [item] = await appTester(operation.perform, { authData, cleanedRequest: message });
    assert.deepEqual([item.id, item.previousStatus, item.newStatus, item.lead.fullName], ["e1", "NEW", "WON", "Example Buyer"]);

    answer = () => ({ status: 404, body: { error: { code: "WEBHOOK_NOT_FOUND", message: "Gone." } } });
    await appTester(operation.performUnsubscribe, { authData, subscribeData });
    assert.deepEqual([seen[1].method, seen[1].path], ["DELETE", "/api/v1/webhooks/w1"]);
    answer = () => ({ status: 500, body: {} });
    await assert.rejects(() => appTester(operation.performUnsubscribe, { authData, subscribeData }), /did not remove the subscription/);
  });

  it("every trigger's examples have the shape of its sample", async () => {
    for (const trigger of Object.values(App.triggers)) {
      const record = trigger.noun.toLowerCase();
      answer = () => ({ body: { data: [{ id: "r1", type: "x", createdAt: "2026-12-26T08:00:00Z", change: null, data: { [record]: samples[record] } }] } });
      const [item] = await appTester(trigger.operation.performList, { authData });
      assert.deepEqual(Object.keys(item), Object.keys(trigger.operation.sample), trigger.key);
    }
  });

  it("shows a deal's stage before and after, and keeps other triggers as they were", async () => {
    const change = { previousStatus: "OPEN", status: "OPEN", previousStage: "OFFER", stage: "RESERVED" };
    const message = { id: "e2", type: "deal.stage_changed", createdAt: "2026-12-31T08:00:00Z", change, data: { deal: { ...samples.deal, stage: "RESERVED" } } };
    const [item] = await appTester(App.triggers.deal_stage_changed.operation.perform, { authData, cleanedRequest: message });
    assert.deepEqual([item.previousStatus, item.newStatus, item.previousStage, item.newStage, item.deal.reference], ["OPEN", "OPEN", "OFFER", "RESERVED", "D-00000000"]);
    const sample = App.triggers.deal_won.operation.sample;
    assert.deepEqual([sample.deal.status, sample.deal.stage], ["WON", "TRANSFERRED"]);
    assert.equal("newStage" in App.triggers.lead_status_changed.operation.sample, false, "existing Zaps see the same fields as before");
  });

  it("creates a lead with only the fields that were filled in, once per unique ID", async () => {
    answer = () => ({ status: 201, body: { data: samples.lead } });
    const { perform } = App.creates.create_lead.operation;
    const inputData = { fullName: "Example Buyer", email: "buyer@example.com", phone: "", budgetMin: 0, uniqueId: "row 12", unknownField: "x" };
    await appTester(perform, { authData, inputData }); await appTester(perform, { authData, inputData }); await appTester(perform, { authData, inputData: { ...inputData, uniqueId: "" } });
    assert.deepEqual(seen[0].body, { fullName: "Example Buyer", email: "buyer@example.com", budgetMin: 0 });
    assert.match(seen[0].headers["idempotency-key"], /^[0-9a-f]{64}$/); assert.equal(seen[1].headers["idempotency-key"], seen[0].headers["idempotency-key"]);
    assert.equal(seen[2].headers["idempotency-key"], undefined);
  });

  it("adds a note, and keeps an odd lead ID inside its place in the address", async () => {
    answer = () => ({ status: 201, body: { data: { leadId: "l1", added: true } } });
    await appTester(App.creates.add_note.operation.perform, { authData, inputData: { leadId: "../me", note: "Called back" } });
    assert.equal(seen[0].path, "/api/v1/leads/..%2Fme/notes"); assert.deepEqual(seen[0].body, { note: "Called back" });
  });

  it("finds a lead by email, then by phone, and reports none as an empty list", async () => {
    const { perform } = App.searches.find_lead.operation;
    answer = call => ({ body: { data: call.query.phone ? [samples.lead] : [], nextCursor: null } });
    const inputData = { email: "buyer@example.com", phone: "+971500000000" };
    assert.equal((await appTester(perform, { authData, inputData })).length, 1);
    assert.deepEqual(seen.map(call => call.query), [{ email: "buyer@example.com", limit: "1" }, { phone: "+971500000000", limit: "1" }]);
    assert.deepEqual(await appTester(perform, { authData, inputData: { email: "none@example.com" } }), []);
    await assert.rejects(() => appTester(perform, { authData, inputData: {} }), /Enter an email address or a phone number/);
  });

  it("refuses to send a key to an address without https", async () => {
    const kept = process.env.ESTATEOS_URL;
    try { process.env.ESTATEOS_URL = "http://estateos.example.com"; await assert.rejects(() => appTester(App.authentication.test, { authData }), /must start with https/); }
    finally { process.env.ESTATEOS_URL = kept; }
  });
});
