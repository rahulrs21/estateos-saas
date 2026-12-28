import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  connectionProblem, contactTags, mailchimpProblem, MailchimpError, parseMailchimpEvent, splitName, subscriberHash, syncContact, tagChanges, type AudienceApi, type DueContact, type MemberRecord, type MemberStore,
} from "../src/modules/integrations/mailchimp";
import { integrationApps, type OverviewRows } from "../src/modules/integrations/model";
import { marketingConsentSchema } from "../src/modules/integrations/validation";

// Phase 8D (docs/INTEGRATIONS_PLAN.md#8d-mailchimp). A fake audience in memory; nothing is sent anywhere.
const NOW = Date.parse("2026-12-26T10:00:00.000Z");
const at = (minutes: number) => new Date(NOW + minutes * 60_000).toISOString();
const EMAIL = "buyer@example.test";

function world(people: Record<string, { status: string; lastChanged?: string }> = {}, options: { shared?: boolean; put?: (email: string, phone: string | null) => void; tags?: () => void } = {}) {
  const calls: string[] = [], saved: MemberRecord[] = [], withdrawn: Array<[string, string]> = [], bodies: unknown[] = [];
  const api: AudienceApi = {
    async member(email) { calls.push(`member ${email}`); const found = people[email]; return found ? { status: found.status, lastChanged: found.lastChanged ?? at(-1000) } : null; },
    async put(email, fields) { calls.push(`put ${email}`); bodies.push(fields); options.put?.(email, fields.phone); people[email] ??= { status: "subscribed" }; return { status: people[email].status }; },
    async setTags(email, changes, quiet) { calls.push(`tags ${email} ${changes.map(change => `${change.status === "active" ? "+" : "-"}${change.name}`).join(",")} ${quiet ? "quiet" : "loud"}`); options.tags?.(); },
    async unsubscribe(email) { calls.push(`unsubscribe ${email}`); if (people[email]) people[email].status = "unsubscribed"; },
  };
  const store: MemberStore = {
    async save(record) { saved.push({ ...record }); },
    async withdraw(email, moment) { withdrawn.push([email, moment]); },
    async sharedByAnother() { return options.shared ?? false; },
  };
  const last = () => saved[saved.length - 1];
  return { api, store, calls, saved, withdrawn, bodies, last, run: (row: DueContact) => syncContact(row, api, store, () => NOW), writes: () => calls.filter(call => !call.startsWith("member ")) };
}
const contact = (changes: Partial<DueContact> = {}): DueContact => ({
  id: "c1", fullName: "Sara Al Mansoori", email: EMAIL, phone: "+971500000001", agreed: true, consentAt: at(-60), sentEmail: null, state: null, stateAt: null, sentTags: [], checkedAt: null, changedAt: at(-1),
  facts: { statuses: ["QUALIFIED"], sources: ["Website"], agents: ["Omar"] }, ...changes,
});
const sent = (changes: Partial<DueContact> = {}) => contact({ sentEmail: EMAIL, state: "SUBSCRIBED", stateAt: at(-30), sentTags: ["Status: Qualified", "Source: Website", "Agent: Omar"], checkedAt: at(-30), ...changes });

describe("Mailchimp: who is sent", () => {
  it("adds a person who agreed, with their name, phone and tags", async () => {
    const w = world();
    assert.equal(await w.run(contact()), "SENT");
    assert.deepEqual(w.writes(), [`put ${EMAIL}`, `tags ${EMAIL} +Status: Qualified,+Source: Website,+Agent: Omar quiet`]);
    assert.deepEqual(w.bodies, [{ firstName: "Sara", lastName: "Al Mansoori", phone: "+971500000001" }]);
    assert.deepEqual([w.last().email, w.last().state, w.last().checkedAt, w.last().errorCode], [EMAIL, "SUBSCRIBED", at(-1), null]);
  });
  it("sends nothing for a person who did not agree and was never sent", async () => {
    const w = world();
    assert.equal(await w.run(contact({ agreed: false })), "KEPT_OUT");
    assert.deepEqual([w.calls, w.saved], [[], []]);
  });
  it("notes the address before sending it, so an interruption cannot lose track of a person", async () => {
    const w = world({}, { put: () => { throw new MailchimpError("WAIT", "TIMEOUT"); } });
    await assert.rejects(() => w.run(contact()), /TIMEOUT/);
    assert.deepEqual(w.saved.map(row => [row.email, row.state]), [[EMAIL, "SENDING"]]);
    assert.ok(Date.parse(w.saved[0].checkedAt) < Date.parse(at(-1)), "still due");
    // The consent is withdrawn before the next attempt: Mailchimp may have stored the person, so they are unsubscribed.
    const next = world({ [EMAIL]: { status: "subscribed" } });
    assert.equal(await next.run(contact({ agreed: false, sentEmail: EMAIL, state: "SENDING" })), "UNSUBSCRIBED");
    assert.deepEqual(next.writes(), [`unsubscribe ${EMAIL}`]);
  });
  it("never adds or touches somebody who unsubscribed, bounced or was archived in Mailchimp", async () => {
    for (const [status, state] of [["unsubscribed", "UNSUBSCRIBED"], ["cleaned", "CLEANED"], ["archived", "ARCHIVED"]]) {
      for (const row of [contact(), sent()]) {
        const w = world({ [EMAIL]: { status } });
        assert.equal(await w.run(row), "KEPT_OUT", status);
        assert.deepEqual([w.writes(), w.last().state], [[], state], status);
      }
    }
  });
  it("ends the consent when the person unsubscribed after giving it, and only then", async () => {
    const after = world({ [EMAIL]: { status: "unsubscribed", lastChanged: at(-10) } });
    await after.run(sent({ consentAt: at(-60) }));
    assert.deepEqual(after.withdrawn, [[EMAIL, at(-10)]]);
    const before = world({ [EMAIL]: { status: "unsubscribed", lastChanged: at(-90) } });
    await before.run(sent({ consentAt: at(-60) }));
    assert.deepEqual([before.withdrawn, before.writes()], [[], []], "agreed again since, but only the person can subscribe again");
  });
  it("does not add back somebody who disappeared from the audience, unless they agreed again later", async () => {
    const gone = world();
    assert.equal(await gone.run(sent()), "KEPT_OUT");
    assert.deepEqual([gone.writes(), gone.last().state], [[], "REMOVED"]);
    const still = world();
    assert.equal(await still.run(sent({ state: "REMOVED", stateAt: at(-20), consentAt: at(-60) })), "KEPT_OUT");
    assert.deepEqual(still.writes(), []);
    const again = world();
    assert.equal(await again.run(sent({ state: "REMOVED", stateAt: at(-20), consentAt: at(-5) })), "SENT");
    assert.equal(again.last().state, "SUBSCRIBED");
  });
  it("stops on a status it does not know instead of guessing", async () => {
    const w = world({ [EMAIL]: { status: "something-new" } });
    assert.equal(await w.run(contact()), "FAILED");
    assert.deepEqual([w.writes(), w.last().errorCode], [[], "UNKNOWN_STATUS"]);
  });
});

describe("Mailchimp: withdrawals and new addresses", () => {
  it("unsubscribes a person whose consent was withdrawn, once", async () => {
    const w = world({ [EMAIL]: { status: "subscribed" } });
    assert.equal(await w.run(sent({ agreed: false })), "UNSUBSCRIBED");
    assert.deepEqual([w.writes(), w.last().state], [[`unsubscribe ${EMAIL}`], "UNSUBSCRIBED"]);
    const again = world({ [EMAIL]: { status: "unsubscribed" } });
    await again.run(sent({ agreed: false, state: "UNSUBSCRIBED" }));
    assert.deepEqual(again.calls, []);
  });
  it("unsubscribes the old address when it changes, and adds the new one only with its own consent", async () => {
    const without = world({ [EMAIL]: { status: "subscribed" } });
    assert.equal(await without.run(sent({ email: "new@example.test", agreed: false })), "UNSUBSCRIBED");
    assert.deepEqual(without.writes(), [`unsubscribe ${EMAIL}`]);
    const withConsent = world({ [EMAIL]: { status: "subscribed" } });
    assert.equal(await withConsent.run(sent({ email: "new@example.test" })), "SENT");
    assert.deepEqual(withConsent.writes().slice(0, 2), [`unsubscribe ${EMAIL}`, "put new@example.test"]);
    assert.equal(withConsent.last().email, "new@example.test");
  });
  it("keeps the old address when another contact agreed for it", async () => {
    const w = world({ [EMAIL]: { status: "subscribed" } }, { shared: true });
    await w.run(sent({ agreed: false }));
    assert.deepEqual(w.writes(), []);
  });
});

describe("Mailchimp: tags, names and refusals", () => {
  it("changes only the tags EstateOS set, and lets automations react to a later change", async () => {
    const w = world({ [EMAIL]: { status: "subscribed" } });
    await w.run(sent({ facts: { statuses: ["VIEWING_SCHEDULED"], sources: ["Website"], agents: [] } }));
    assert.deepEqual(w.writes()[1], `tags ${EMAIL} +Status: Viewing Scheduled,-Status: Qualified,-Agent: Omar loud`);
    assert.deepEqual(tagChanges(["A"], ["A"]), []);
  });
  it("makes no tag call when nothing changed, and keeps the old tags on record if the call fails", async () => {
    const same = world({ [EMAIL]: { status: "subscribed" } });
    await same.run(sent());
    assert.deepEqual(same.writes(), [`put ${EMAIL}`]);
    const failing = world({}, { tags: () => { throw new MailchimpError("RECORD", "400_BAD_REQUEST", "Too many tags"); } });
    assert.equal(await failing.run(contact()), "FAILED");
    assert.deepEqual([failing.last().state, failing.last().tags, failing.last().errorDetail], ["SUBSCRIBED", [], "Too many tags"]);
  });
  it("limits tags in number and length and removes repeats", () => {
    assert.equal(contactTags({ statuses: [], sources: Array.from({ length: 40 }, (_, index) => `S${index}`), agents: [] }).length, 20);
    assert.equal(contactTags({ statuses: ["NEW", "NEW"], sources: ["x".repeat(300)], agents: [] })[1].length, 100);
    assert.deepEqual(contactTags({ statuses: ["NEW", "NEW"], sources: [], agents: [] }), ["Status: New"]);
  });
  it("tries once without the phone number when the audience refuses its format", async () => {
    const w = world({}, { put: (_email, phone) => { if (phone) throw new MailchimpError("RECORD", "400_INVALID_RESOURCE", "PHONE: Please enter a valid phone number"); } });
    assert.equal(await w.run(contact()), "SENT");
    assert.deepEqual(w.bodies.map(body => (body as { phone: string | null }).phone), ["+971500000001", null]);
  });
  it("remembers a refused contact for a day, and passes on problems of the whole company", async () => {
    const refused = world({}, { put: () => { throw new MailchimpError("RECORD", "400_INVALID_RESOURCE", "looks fake or invalid"); } });
    assert.equal(await refused.run(contact()), "FAILED");
    assert.deepEqual([refused.last().errorDetail, refused.last().nextAttemptAt, refused.last().checkedAt], ["looks fake or invalid", at(24 * 60), at(-1)]);
    for (const kind of ["RECONNECT", "WAIT"] as const) await assert.rejects(() => world({}, { put: () => { throw new MailchimpError(kind, "X"); } }).run(contact()));
  });
  it("splits names, and names a member by the hash of the lower-case address", () => {
    assert.deepEqual(splitName("  Madonna "), { firstName: "Madonna", lastName: "" });
    assert.deepEqual(splitName("Ali  bin Saeed"), { firstName: "Ali", lastName: "bin Saeed" });
    assert.equal(subscriberHash("Urist.McVankab@freddiesjokes.com"), subscriberHash("urist.mcvankab@freddiesjokes.com"));
    assert.equal(subscriberHash("a@b.co").length, 32);
  });
});

describe("Mailchimp: answers and messages", () => {
  it("tells a lost connection, a pause, a missing record and a refused contact apart", () => {
    const kinds = ([[401, { title: "API Key Invalid" }], [403, { title: "Forbidden" }], [403, null], [429, { title: "TooManyRequests" }], [500, null], [404, { title: "Resource Not Found" }], [400, { title: "Invalid Resource" }]] as const).map(([status, body]) => mailchimpProblem(status, body).kind);
    assert.deepEqual(kinds, ["RECONNECT", "RECONNECT", "WAIT", "WAIT", "WAIT", "NOT_FOUND", "RECORD"]);
    const problem = mailchimpProblem(400, { title: "Invalid Resource", detail: "Not valid.", errors: [{ field: "PHONE", message: "Bad number" }] });
    assert.deepEqual([problem.code, problem.detail], ["400_INVALID_RESOURCE", "Not valid. PHONE: Bad number"]);
    assert.match(connectionProblem("401_API_KEY_INVALID")!, /Connect Mailchimp again/);
    assert.match(connectionProblem("AUDIENCE_GONE")!, /Choose another/);
    assert.equal(connectionProblem(null), null);
  });
  it("reads the events it uses from form data and JSON, and ignores the rest", () => {
    const form = (type: string, data: Record<string, string>) => new URLSearchParams({ type, ...Object.fromEntries(Object.entries(data).map(([key, value]) => [`data[${key}]`, value])) }).toString();
    assert.deepEqual(parseMailchimpEvent(form("unsubscribe", { list_id: "abc1", email: "Buyer@Example.test" })), { type: "unsubscribe", listId: "abc1", email: EMAIL });
    assert.deepEqual(parseMailchimpEvent(JSON.stringify({ type: "cleaned", data: { list_id: "abc1", email: EMAIL } })), { type: "cleaned", listId: "abc1", email: EMAIL });
    assert.deepEqual(parseMailchimpEvent(form("upemail", { list_id: "abc1", old_email: EMAIL, new_email: "new@example.test" })), { type: "upemail", listId: "abc1", email: EMAIL });
    for (const body of ["", "{", "{}", form("subscribe", { list_id: "abc1", email: EMAIL }), form("unsubscribe", { list_id: "abc1" }), JSON.stringify({ type: "unsubscribe", data: { list_id: 5, email: EMAIL } })]) assert.equal(parseMailchimpEvent(body), null, body);
  });
});

describe("Marketing consent and the overview", () => {
  it("needs to know how the person agreed, but not why they stopped", () => {
    assert.equal(marketingConsentSchema.safeParse({ given: true, email: EMAIL, note: null }).success, false);
    assert.equal(marketingConsentSchema.safeParse({ given: true, email: EMAIL, note: "  a " }).success, false);
    assert.equal(marketingConsentSchema.safeParse({ given: true, email: EMAIL, note: "Signed the form" }).success, true);
    assert.equal(marketingConsentSchema.safeParse({ given: false, email: EMAIL, note: null }).success, true);
    assert.equal(marketingConsentSchema.safeParse({ given: true, email: EMAIL, note: "Signed", organizationId: "x" }).success, false);
  });
  it("shows Mailchimp's real state", () => {
    const rows: OverviewRows = { channels: [], metaPages: [], metaAdAccounts: [], adPlatformAccounts: [], callProviders: [], portals: [], webhooks: [], keys: [] };
    const state = (mailchimp: OverviewRows["mailchimp"]) => integrationApps({ ...rows, mailchimp }).find(app => app.id === "mailchimp")!;
    assert.equal(state(null).state, "NOT_CONNECTED");
    assert.deepEqual([state({ status: "ACTIVE", audienceName: "Buyers" }).state, state({ status: "ACTIVE", audienceName: "Buyers" }).summary], ["CONNECTED", "audience Buyers"]);
    for (const status of ["CHOOSE_AUDIENCE", "NEEDS_RECONNECT"]) assert.equal(state({ status }).state, "ATTENTION");
  });
});
