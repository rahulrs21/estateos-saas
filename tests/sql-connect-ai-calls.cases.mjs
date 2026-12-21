import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { before, describe, it } from "node:test";
import { fixture as f } from "./fixtures/sql-connect-fixtures.mjs";

// AI calling agent in the database (docs/AI_CALLING_AGENT_PLAN.md). Synthetic people and numbers only.
const uuid = (value) => String(value).replaceAll("-", "").toLowerCase();
const phone = () => `+97150${String(Math.floor(Math.random() * 1e7)).padStart(7, "0")}`;
const inMinutes = (minutes) => new Date(Date.now() + minutes * 60_000).toISOString();

export function registerAiCallCases({ sdk, run, forbidden, dc }) {
  describe("AI calling agent", { concurrency: false }, () => {
    const server = async (operation, variables) => (await operation(dc, variables)).data;
    const rejectsWith = (promise, token) => assert.rejects(promise, error => String(error?.message ?? "").includes(token));

    const newLead = async (extra = {}) => {
      const number = phone();
      const created = await run(sdk.createLead, "owner-a", {organizationId: f.orgA, fullName: `AI call test ${randomUUID().slice(0, 8)}`, phone: number, normalizedPhone: number,
        assignedMembershipId: f.memberAgentA, ...extra});
      return {leadId: created.lead.id, number};
    };
    const card = (leadId, uid = "owner-a") => run(sdk.getLeadAiCall, uid, {organizationId: f.orgA, leadId});
    const settingsVars = (extra = {}) => ({
      organizationId: f.orgA, create: false, expectedRevision: 1, enabled: true, delayMinutes: 30, maxAttempts: 2, retryDelayMinutes: 60, leadSourceIds: "", membershipIds: "",
      dailyCallCap: 20, monthlyMinuteCap: 300, disclosureText: "Hi, this is the virtual assistant, an AI, calling about your enquiry.", hasConnection: false, providerConnectionId: null,
      hasLine: false, phoneLineId: null, ...extra,
    });
    const newJob = async (leadId, attempt = 1, dueAt = inMinutes(-1)) => {
      const id = randomUUID();
      await server(sdk.createAiCallJob, {organizationId: f.orgA, id, leadId, attempt, dueAt});
      return id;
    };
    const claim = (id, claimToken = randomUUID()) =>
      server(sdk.claimAiCallJob, {organizationId: f.orgA, id, claimToken, now: new Date().toISOString(), leaseUntil: inMinutes(2)}).then(() => claimToken);
    const start = (id, claimToken, number, extra = {}) => server(sdk.startAiCallJob, {organizationId: f.orgA, id, claimToken, callId: randomUUID(), number, simulated: true,
      providerConnectionId: null, phoneLineId: null, callerNumber: null, actorUid: "owner-a", ...extra});
    const slots = Object.fromEntries([1, 2, 3, 4, 5, 6].flatMap(index => [[`s${index}`, false], [`s${index}Field`, ""], [`s${index}Current`, null], [`s${index}Value`, ""]]));
    const complete = (id, extra = {}) => server(sdk.completeAiCallJob, {
      organizationId: f.orgA, id, outcome: sdk.AiCallOutcome.REQUIREMENTS_CAPTURED, callbackAt: null, requirementsJson: null, appliedFields: null, summary: null, durationSeconds: 90,
      note: "AI call: Requirements captured.", actorUid: "owner-a",
      fillLocation: false, location: null, fillPropertyType: false, propertyType: null, fillBedrooms: false, bedrooms: null, fillBudgetMin: false, budgetMin: null, fillBudgetMax: false, budgetMax: null,
      ...slots, hasFollowUp: false, followUpId: randomUUID(), followUpTitle: "AI call", followUpAt: inMinutes(1), notificationId: randomUUID(), notificationTitle: "AI call", notificationBody: "",
      hasSuppression: false, suppressionId: randomUUID(), suppressionNumber: "", suppressionScope: sdk.CommunicationSuppressionScope.ALL, suppressionReason: sdk.CommunicationSuppressionReason.OPT_OUT,
      hasRetry: false, retryId: randomUUID(), retryAt: inMinutes(60), setCallStatus: true, callStatus: sdk.CallStatus.COMPLETED, ...extra,
    });

    before(async () => {
      // The first save creates the row; repeated suite runs on one database find it already there.
      const existing = (await run(sdk.getAiCallSettings, "owner-a", {organizationId: f.orgA})).settings;
      if (!existing) await run(sdk.saveAiCallSettings, "owner-a", settingsVars({create: true, expectedRevision: 0}));
    });

    it("only owners and administrators read or change AI calling, and the greeting must disclose the AI", async () => {
      await forbidden(sdk.getAiCallSettings, "agent-a", {organizationId: f.orgA});
      await forbidden(sdk.getAiCallSettings, "manager-a", {organizationId: f.orgA});
      await forbidden(sdk.getAiCallSettings, "owner-b", {organizationId: f.orgA});
      const current = (await run(sdk.getAiCallSettings, "admin-a", {organizationId: f.orgA})).settings;
      await rejectsWith(run(sdk.saveAiCallSettings, "agent-a", settingsVars({expectedRevision: current.revision})), "COMMUNICATION_ADMIN_REQUIRED");
      await forbidden(sdk.saveAiCallSettings, "admin-a", settingsVars({expectedRevision: current.revision, disclosureText: "Hello, this is Sara from the agency calling about your enquiry."}));
      await forbidden(sdk.saveAiCallSettings, "admin-a", settingsVars({expectedRevision: current.revision, delayMinutes: 1}));
      await run(sdk.saveAiCallSettings, "admin-a", settingsVars({expectedRevision: current.revision}));
      await rejectsWith(run(sdk.saveAiCallSettings, "owner-a", settingsVars({expectedRevision: current.revision})), "AI_CALL_SETTINGS_CHANGED");
      // A connection or line that is not this company's Retell connection / voice assistant line is refused.
      await rejectsWith(run(sdk.saveAiCallSettings, "owner-a", settingsVars({expectedRevision: current.revision + 1, hasConnection: true, providerConnectionId: randomUUID()})), "AI_CALL_LINE_INVALID");
      await rejectsWith(run(sdk.saveAiCallSettings, "owner-a", settingsVars({expectedRevision: current.revision + 1, hasLine: true, phoneLineId: randomUUID()})), "AI_CALL_LINE_INVALID");
      // Leave the row saved by owner-a: the AI's activity is recorded under the last administrator who saved.
      await run(sdk.saveAiCallSettings, "owner-a", settingsVars({expectedRevision: current.revision + 1}));
    });

    it("members can never call the worker's server-only operations", async () => {
      const {leadId} = await newLead();
      await forbidden(sdk.listAiCallOrganizations, "owner-a", undefined);
      await forbidden(sdk.createAiCallJob, "owner-a", {organizationId: f.orgA, id: randomUUID(), leadId, attempt: 1, dueAt: inMinutes(5)});
      await forbidden(sdk.aiCallWorkerState, "owner-a", {organizationId: f.orgA, createdFrom: inMinutes(-1440), createdTo: inMinutes(0), now: inMinutes(0), dayStart: inMinutes(-60), monthStart: inMinutes(-1440), staleBefore: inMinutes(-30)});
      await forbidden(sdk.aiCallOutcomeState, "owner-a", {organizationId: f.orgA, id: randomUUID()});
    });

    it("the first response is recorded once, by the first responding action, and never overwritten", async () => {
      const {leadId, number} = await newLead();
      assert.equal((await card(leadId)).lead.firstResponseAt, null);
      await run(sdk.logLeadCall, "agent-a", {organizationId: f.orgA, id: randomUUID(), leadId, direction: sdk.CallDirection.OUTBOUND, callType: sdk.CallType.FOLLOW_UP,
        callStatus: sdk.CallStatus.NO_ANSWER, outcome: null, startedAt: inMinutes(-1), durationSeconds: 0, notes: null, counterpartyNumber: number, followUpRequired: false,
        hasViewing: false, viewingId: null, suppress: false, suppressionId: randomUUID(), emitEvent: false});
      const first = (await card(leadId)).lead;
      assert.ok(first.firstResponseAt);
      assert.equal(first.firstResponseKind, "CALL_LOGGED");
      await run(sdk.changeLeadStatus, "agent-a", {organizationId: f.orgA, leadId, status: sdk.LeadStatus.CONTACTED});
      const after = (await card(leadId)).lead;
      assert.equal(after.firstResponseAt, first.firstResponseAt);
      assert.equal(after.firstResponseKind, "CALL_LOGGED");

      const {leadId: statusLead} = await newLead();
      await run(sdk.changeLeadStatus, "agent-a", {organizationId: f.orgA, leadId: statusLead, status: sdk.LeadStatus.CONTACTED});
      assert.equal((await card(statusLead)).lead.firstResponseKind, "STATUS_CHANGED");
    });

    it("\"I'm handling this\" records the response and cancels pending AI calls; other companies cannot see or touch the lead", async () => {
      const {leadId} = await newLead();
      const jobId = await newJob(leadId, 1, inMinutes(20));
      await forbidden(sdk.getLeadAiCall, "owner-b", {organizationId: f.orgA, leadId});
      await forbidden(sdk.markLeadHandling, "owner-b", {organizationId: f.orgA, leadId});
      await run(sdk.markLeadHandling, "agent-a", {organizationId: f.orgA, leadId});
      const lead = (await card(leadId, "agent-a")).lead;
      assert.equal(lead.firstResponseKind, "HANDLING");
      const job = lead.jobs.find(item => uuid(item.id) === uuid(jobId));
      assert.equal(job.status, "CANCELLED");
      assert.equal(job.skipReason, "RESPONDED");
    });

    it("a lead gets one job per attempt, and a job is claimed by one worker at a time", async () => {
      const {leadId} = await newLead();
      const jobId = await newJob(leadId);
      await assert.rejects(() => newJob(leadId), "the same lead and attempt twice");
      const token = await claim(jobId);
      await rejectsWith(claim(jobId), "AI_CALL_JOB_TAKEN");
      await rejectsWith(server(sdk.deferAiCallJob, {organizationId: f.orgA, id: jobId, claimToken: randomUUID(), dueAt: inMinutes(30)}), "AI_CALL_LEASE_LOST");
      await server(sdk.deferAiCallJob, {organizationId: f.orgA, id: jobId, claimToken: token, dueAt: inMinutes(30)});
      await rejectsWith(claim(jobId), "AI_CALL_JOB_TAKEN"); // not due yet
    });

    it("the call is never started once someone responded, even after the job was claimed", async () => {
      const {leadId, number} = await newLead();
      const jobId = await newJob(leadId);
      const token = await claim(jobId);
      await run(sdk.changeLeadStatus, "agent-a", {organizationId: f.orgA, leadId, status: sdk.LeadStatus.CONTACTED});
      await rejectsWith(start(jobId, token, number), "AI_CALL_LEAD_RESPONDED");
      await rejectsWith(start(jobId, randomUUID(), number), "AI_CALL_LEASE_LOST");
      await server(sdk.skipAiCallJob, {organizationId: f.orgA, id: jobId, claimToken: token, reason: "RESPONDED", actorUid: "owner-a"});
      assert.equal((await card(leadId)).lead.jobs[0].status, "SKIPPED");
    });

    it("the worker finds new leads nobody answered, without a job, and not the ones a person responded to", async () => {
      const {leadId: waiting} = await newLead();
      const {leadId: answered} = await newLead();
      await run(sdk.markLeadHandling, "agent-a", {organizationId: f.orgA, leadId: answered});
      const state = () => server(sdk.aiCallWorkerState, {organizationId: f.orgA, createdFrom: inMinutes(-60), createdTo: inMinutes(1), now: inMinutes(0), dayStart: inMinutes(-600), monthStart: inMinutes(-1440), staleBefore: inMinutes(-30)});
      const due = (await state()).dueLeads.map(lead => uuid(lead.id));
      assert.ok(due.includes(uuid(waiting)));
      assert.ok(!due.includes(uuid(answered)));
      await newJob(waiting, 1, inMinutes(10));
      assert.ok(!(await state()).dueLeads.map(lead => uuid(lead.id)).includes(uuid(waiting)), "a lead with a job is not picked up again");
    });

    it("a real call still waiting for its result is listed for closing, a simulated one never is", async () => {
      const {leadId: realLead, number: realNumber} = await newLead();
      const real = await newJob(realLead);
      await start(real, await claim(real), realNumber, {simulated: false});
      const {leadId: simLead, number: simNumber} = await newLead();
      const simulated = await newJob(simLead);
      await start(simulated, await claim(simulated), simNumber);
      const state = await server(sdk.aiCallWorkerState, {organizationId: f.orgA, createdFrom: inMinutes(-60), createdTo: inMinutes(-30), now: inMinutes(0), dayStart: inMinutes(-600),
        monthStart: inMinutes(-1440), staleBefore: inMinutes(1)});
      const stale = state.staleCalls.map(job => uuid(job.id));
      assert.ok(stale.includes(uuid(real)));
      assert.ok(!stale.includes(uuid(simulated)));
      assert.ok(state.today[0].count >= 1, "real calls count towards the daily cap");
    });

    it("a finished call fills only empty fields, keeps differing answers as suggestions, and records once", async () => {
      const {leadId, number} = await newLead({preferredLocation: "Jumeirah Village Circle"});
      const jobId = await newJob(leadId);
      const token = await claim(jobId);
      await start(jobId, token, number);
      const calling = (await card(leadId)).lead.jobs[0];
      assert.equal(calling.status, "CALLING");
      assert.equal(calling.simulated, true);
      const followUpId = randomUUID();
      const retryId = randomUUID();
      await complete(jobId, {
        fillLocation: true, location: "Overwritten?", fillPropertyType: true, propertyType: "VILLA", fillBudgetMax: true, budgetMax: 3_000_000,
        s1: true, s1Field: "preferredLocation", s1Current: "Jumeirah Village Circle", s1Value: "Dubai Marina",
        hasFollowUp: true, followUpId, followUpTitle: "AI call: requirements captured, call the lead", hasRetry: false, retryId,
      });
      const lead = (await run(sdk.getLead, "owner-a", {organizationId: f.orgA, leadId})).lead;
      assert.equal(lead.preferredLocation, "Jumeirah Village Circle", "an existing value is never overwritten, even if the server asked");
      assert.equal(lead.propertyType, "VILLA");
      assert.equal(lead.budgetMax, 3_000_000);
      const after = (await card(leadId, "agent-a")).lead;
      assert.equal(after.jobs[0].status, "DONE");
      assert.equal(after.suggestions.length, 1);
      assert.equal(after.suggestions[0].suggestedValue, "Dubai Marina");
      await rejectsWith(complete(jobId), "AI_CALL_JOB_CHANGED");
    });

    it("an unanswered call schedules the retry and an opt-out suppresses the number", async () => {
      const {leadId, number} = await newLead();
      const jobId = await newJob(leadId);
      await start(jobId, await claim(jobId), number);
      const suppressionId = randomUUID();
      await complete(jobId, {outcome: sdk.AiCallOutcome.OPTED_OUT, hasSuppression: true, suppressionId, suppressionNumber: number, callStatus: sdk.CallStatus.COMPLETED});
      const facts = await server(sdk.callComplianceFacts, {organizationId: f.orgA, number, since: inMinutes(-10)});
      assert.ok(facts.suppressions.some(item => uuid(item.id) === uuid(suppressionId) && item.scope === "ALL"));

      const {leadId: missed, number: missedNumber} = await newLead();
      const first = await newJob(missed);
      await start(first, await claim(first), missedNumber);
      const retryId = randomUUID();
      await complete(first, {outcome: sdk.AiCallOutcome.NO_ANSWER, hasRetry: true, retryId, retryAt: inMinutes(60), callStatus: sdk.CallStatus.NO_ANSWER});
      const jobs = (await card(missed)).lead.jobs;
      assert.equal(jobs.length, 2);
      assert.equal(jobs[0].attempt, 2);
      assert.equal(jobs[0].status, "SCHEDULED");
    });

    it("the leads list filters by AI call result and shows the latest result, within the member's own leads", async () => {
      const finished = async (extra) => {
        const lead = await newLead();
        const jobId = await newJob(lead.leadId);
        await start(jobId, await claim(jobId), lead.number);
        await complete(jobId, extra);
        return lead.leadId;
      };
      const callbackAt = inMinutes(24 * 60);
      const callback = await finished({outcome: sdk.AiCallOutcome.CALLBACK_REQUESTED, callbackAt});
      const captured = await finished({requirementsJson: JSON.stringify({propertyType: "VILLA"})});
      const nothing = await finished({outcome: sdk.AiCallOutcome.NOT_INTERESTED});
      const {leadId: untouched} = await newLead();
      const list = (uid, extra) => run(sdk.listLeads, uid, {organizationId: f.orgA, limit: 100, offset: 0, ...extra});
      const ids = (data) => data.leads.map(lead => uuid(lead.id));

      const callbacks = await list("owner-a", {aiFiltered: true, aiOutcome: sdk.AiCallOutcome.CALLBACK_REQUESTED});
      assert.ok(ids(callbacks).includes(uuid(callback)));
      assert.ok(!ids(callbacks).includes(uuid(captured)) && !ids(callbacks).includes(uuid(untouched)));
      const row = callbacks.leads.find(lead => uuid(lead.id) === uuid(callback));
      assert.equal(row.aiCalls[0].outcome, "CALLBACK_REQUESTED");
      assert.equal(Date.parse(row.aiCalls[0].callbackAt), Date.parse(callbackAt));

      const requirements = await list("owner-a", {aiFiltered: true, aiRequirementsMissing: false});
      assert.ok(ids(requirements).includes(uuid(captured)));
      assert.ok(!ids(requirements).includes(uuid(nothing)) && !ids(requirements).includes(uuid(untouched)));

      // Without the filter nothing is hidden, and a lead never called has no AI result.
      const all = await list("owner-a", {});
      assert.ok(ids(all).includes(uuid(untouched)) && ids(all).includes(uuid(nothing)));
      assert.deepEqual(all.leads.find(lead => uuid(lead.id) === uuid(untouched)).aiCalls, []);
      // The filter only narrows the member's own leads; the server refuses a filter with nothing to filter by.
      assert.ok(ids(await list("agent-a", {aiFiltered: true, aiOutcome: sdk.AiCallOutcome.CALLBACK_REQUESTED})).includes(uuid(callback)));
      assert.equal((await list("owner-b", {organizationId: f.orgB, aiFiltered: true, aiOutcome: sdk.AiCallOutcome.CALLBACK_REQUESTED})).leads.length, 0);
      await forbidden(sdk.listLeads, "owner-a", {organizationId: f.orgA, limit: 10, offset: 0, aiFiltered: true});
    });

    it("test calls: owners and administrators only, on the company's verified Retell connection, with the result stored once", async () => {
      const connection = randomUUID();
      await run(sdk.createCommunicationProvider, "owner-a", {organizationId: f.orgA, id: connection, providerType: sdk.CommunicationProviderType.RETELL, displayName: "Test Retell",
        secretRef: "COMMS_TEST_RETELL_KEY", externalAccountId: "agent_test123"});
      const create = (uid, extra = {}) => run(sdk.createAiCallTestCall, uid, {organizationId: f.orgA, id: randomUUID(), providerConnectionId: connection, toNumber: phone(), ...extra});
      await rejectsWith(create("owner-a"), "AI_CALL_LINE_INVALID"); // not verified yet
      const row = (await run(sdk.listCommunicationProviders, "owner-a", {organizationId: f.orgA})).connections.find(item => uuid(item.id) === uuid(connection));
      await server(sdk.recordCommunicationProviderVerification, {organizationId: f.orgA, id: connection, expectedRevision: row.revision, actorUid: "owner-a", verified: true, note: "Synthetic"});
      await rejectsWith(create("agent-a"), "COMMUNICATION_ADMIN_REQUIRED");
      await rejectsWith(create("manager-a"), "COMMUNICATION_ADMIN_REQUIRED");
      await forbidden(sdk.createAiCallTestCall, "owner-b", {organizationId: f.orgA, id: randomUUID(), providerConnectionId: connection, toNumber: phone()});
      await forbidden(sdk.createAiCallTestCall, "owner-a", {organizationId: f.orgA, id: randomUUID(), providerConnectionId: connection, toNumber: "0501234567"});
      await assert.rejects(() => create("owner-a", {providerConnectionId: randomUUID()}), "a connection that is not the company's");

      const id = randomUUID();
      await create("admin-a", {id});
      for (const [operation, variables] of [[sdk.setAiCallTestProviderCall, {organizationId: f.orgA, id, providerCallId: "call_x"}], [sdk.completeAiCallTestCall, {organizationId: f.orgA, id, resultJson: "{}"}],
        [sdk.failAiCallTestCall, {organizationId: f.orgA, id, errorCode: "X"}], [sdk.aiCallTestForProviderCall, {organizationId: f.orgA, providerConnectionId: connection, providerCallId: "call_x"}]]) {
        await forbidden(operation, "owner-a", variables);
      }
      const callId = `call_${randomUUID().slice(0, 12)}`;
      await server(sdk.setAiCallTestProviderCall, {organizationId: f.orgA, id, providerCallId: callId});
      await rejectsWith(server(sdk.setAiCallTestProviderCall, {organizationId: f.orgA, id, providerCallId: "call_other"}), "AI_CALL_TEST_CHANGED");
      assert.equal((await server(sdk.aiCallTestForProviderCall, {organizationId: f.orgB, providerConnectionId: connection, providerCallId: callId})).tests.length, 0, "another company never matches it");
      const found = (await server(sdk.aiCallTestForProviderCall, {organizationId: f.orgA, providerConnectionId: connection, providerCallId: callId})).tests[0];
      assert.equal(found.status, "PLACED");
      await server(sdk.completeAiCallTestCall, {organizationId: f.orgA, id, resultJson: JSON.stringify({custom_analysis_data: {outcome: "callback_requested"}})});
      await server(sdk.completeAiCallTestCall, {organizationId: f.orgA, id, resultJson: "{\"second\": true}"});
      const tests = (await run(sdk.getAiCallSettings, "owner-a", {organizationId: f.orgA})).tests;
      const shown = tests.find(item => uuid(item.id) === uuid(id));
      assert.equal(shown.status, "DONE");
      assert.ok(shown.resultJson.includes("callback_requested"), "a repeated delivery never replaces the first result");

      // The member who placed the test (admin-a) is told what the AI captured; nobody else is, and a repeat adds nothing.
      const notify = {organizationId: f.orgA, id, notificationId: randomUUID(), title: "AI test call: requirements captured", body: "The client said: Buy · Dubai Marina · 2 bedrooms."};
      await forbidden(sdk.notifyAiCallTestResult, "admin-a", notify);
      await server(sdk.notifyAiCallTestResult, notify);
      await server(sdk.notifyAiCallTestResult, notify);
      const inbox = async uid => (await run(sdk.listInAppNotifications, uid, {organizationId: f.orgA, limit: 50, offset: 0})).notifications.filter(item => uuid(item.id) === uuid(notify.notificationId));
      const mine = await inbox("admin-a");
      assert.equal(mine.length, 1);
      assert.equal(mine[0].type, "AI_CALL");
      assert.equal(mine[0].body, notify.body);
      assert.equal((await inbox("owner-a")).length, 0, "only the member who placed the test");
      await rejectsWith(server(sdk.notifyAiCallTestResult, {...notify, organizationId: f.orgB, notificationId: randomUUID()}), "AI_CALL_TEST_NOT_FOUND");
    });

    it("suggestions are decided by people who may edit the lead, once, without breaking the budget order", async () => {
      const {leadId, number} = await newLead({budgetMax: 2_000_000});
      const jobId = await newJob(leadId);
      await start(jobId, await claim(jobId), number);
      await complete(jobId, {
        s1: true, s1Field: "propertyType", s1Current: "APARTMENT", s1Value: "VILLA",
        s2: true, s2Field: "budgetMin", s2Current: null, s2Value: "2500000",
      });
      const suggestions = (await card(leadId)).lead.suggestions;
      const type = suggestions.find(item => item.field === "propertyType");
      const budget = suggestions.find(item => item.field === "budgetMin");
      const decide = (uid, suggestion, extra) => run(sdk.decideLeadRequirementSuggestion, uid, {organizationId: f.orgA, id: suggestion.id, field: suggestion.field, accept: true,
        setLocation: false, setPropertyType: false, setBedrooms: false, setBudgetMin: false, setBudgetMax: false, setTransactionType: false, textValue: null, numberValue: null, transactionType: null, ...extra});
      await forbidden(sdk.decideLeadRequirementSuggestion, "owner-b", {organizationId: f.orgA, id: type.id, field: "propertyType", accept: true, setLocation: false, setPropertyType: true, setBedrooms: false,
        setBudgetMin: false, setBudgetMax: false, setTransactionType: false, textValue: "VILLA"});
      await rejectsWith(decide("agent-a", budget, {setBudgetMin: true, numberValue: 2_500_000}), "INVALID_BUDGET_RANGE");
      await decide("agent-a", type, {setPropertyType: true, textValue: "VILLA"});
      assert.equal((await run(sdk.getLead, "agent-a", {organizationId: f.orgA, leadId})).lead.propertyType, "VILLA");
      await rejectsWith(decide("agent-a", type, {setPropertyType: true, textValue: "VILLA"}), "AI_CALL_SUGGESTION_CHANGED");
      await run(sdk.decideLeadRequirementSuggestion, "agent-a", {organizationId: f.orgA, id: budget.id, field: "budgetMin", accept: false, setLocation: false, setPropertyType: false, setBedrooms: false,
        setBudgetMin: false, setBudgetMax: false, setTransactionType: false});
      assert.equal((await card(leadId)).lead.suggestions.length, 0);
    });
  });
}
