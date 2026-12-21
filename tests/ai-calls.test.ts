import assert from "node:assert/strict";
import { test } from "node:test";
import { DEFAULT_RULES, type CommunicationRules } from "../src/modules/communications/compliance";
import { analysisFromProvider } from "../src/modules/ai-calls/analysis";
import { aiCallBlocker, decideAiCall, type AiCallFacts } from "../src/modules/ai-calls/eligibility";
import { AI_CALL_LIVE_ATTESTATION, aiCallSetupSteps, DEFAULT_AI_CALL_SETTINGS, isLiveAttested, settingsFrom, type AiCallSetupFacts } from "../src/modules/ai-calls/model";
import { RETELL_AGENT_PROMPT, RETELL_AGENT_SETTINGS, RETELL_END_CALL_DESCRIPTION, RETELL_POST_CALL_FIELDS } from "../src/modules/ai-calls/retell-prompt";
import { planOutcome } from "../src/modules/ai-calls/outcomes";
import {
  describeRequirements, normalizeBedrooms, normalizePropertyType, normalizeTransactionType, parseBudget, planRequirementWrites, requirementsFromAnalysis, suggestionValue,
  type LeadRequirementValues,
} from "../src/modules/ai-calls/requirements";
import { aiCallWindow, checkCallbackTime, firstAttemptDue, isWithinAiCallHours, nextAiCallTime } from "../src/modules/ai-calls/schedule";

// Asia/Dubai is UTC+4 with no daylight saving: 10:00 local is 06:00Z.
const rules: CommunicationRules = {...DEFAULT_RULES};
const dubai = (local: string) => new Date(`${local}+04:00`);

test("AI calls keep to the stricter of calling and marketing hours", () => {
  assert.deepEqual(aiCallWindow(rules), {start: "09:00", end: "18:00"});
  assert.deepEqual(aiCallWindow({...rules, callingWindowStart: "10:00", callingWindowEnd: "17:00"}), {start: "10:00", end: "17:00"});
  assert.equal(isWithinAiCallHours(dubai("2026-12-01T09:00:00"), rules), true);
  assert.equal(isWithinAiCallHours(dubai("2026-12-01T17:59:00"), rules), true);
  assert.equal(isWithinAiCallHours(dubai("2026-12-01T18:00:00"), rules), false);
  assert.equal(isWithinAiCallHours(dubai("2026-12-01T08:59:00"), rules), false);
});

test("a late-night lead is called at the next morning's opening, not 30 minutes later", () => {
  const due = firstAttemptDue(dubai("2026-12-01T23:40:00"), 30, rules);
  assert.equal(due?.toISOString(), dubai("2026-12-02T09:00:00").toISOString());
  const daytime = firstAttemptDue(dubai("2026-12-01T11:13:00"), 30, rules);
  assert.equal(daytime?.toISOString(), dubai("2026-12-01T11:43:00").toISOString());
  const nearClose = firstAttemptDue(dubai("2026-12-01T17:45:00"), 30, rules);
  assert.equal(nearClose?.toISOString(), dubai("2026-12-02T09:00:00").toISOString());
});

test("another timezone and an empty window are handled", () => {
  const london = {...rules, timeZone: "Europe/London"};
  // 07:00Z in December is 07:00 London: before 09:00.
  assert.equal(nextAiCallTime(new Date("2026-12-01T07:00:00Z"), london)?.toISOString(), "2026-12-01T09:00:00.000Z");
  assert.equal(nextAiCallTime(new Date("2026-12-01T07:00:00Z"), {...rules, callingWindowStart: "19:00"}), null);
});

test("callback times must be in the future, within 30 days and inside calling hours", () => {
  const now = dubai("2026-12-01T10:00:00");
  assert.deepEqual(checkCallbackTime(dubai("2026-12-02T16:30:00").toISOString(), now, rules), {ok: true, at: dubai("2026-12-02T16:30:00")});
  assert.deepEqual(checkCallbackTime(dubai("2026-12-01T09:00:00").toISOString(), now, rules), {ok: false, reason: "PAST"});
  assert.deepEqual(checkCallbackTime(dubai("2027-01-15T10:00:00").toISOString(), now, rules), {ok: false, reason: "TOO_FAR"});
  assert.deepEqual(checkCallbackTime(dubai("2026-12-02T22:00:00").toISOString(), now, rules), {ok: false, reason: "OUTSIDE_HOURS"});
  assert.deepEqual(checkCallbackTime("tomorrow afternoon", now, rules), {ok: false, reason: "INVALID"});
  assert.deepEqual(checkCallbackTime(null, now, rules), {ok: false, reason: "INVALID"});
});

test("spoken budgets become AED amounts", () => {
  assert.deepEqual(parseBudget("1.5 million"), {min: 1_500_000, max: 1_500_000});
  assert.deepEqual(parseBudget("2 to 3m"), {min: 2_000_000, max: 3_000_000});
  assert.deepEqual(parseBudget("between 900 thousand and 1.2 million"), {min: 900_000, max: 1_200_000});
  assert.deepEqual(parseBudget("800k"), {min: 800_000, max: 800_000});
  assert.deepEqual(parseBudget("AED 120,000 a year"), {min: 120_000, max: 120_000});
  assert.deepEqual(parseBudget("up to 2 million"), {max: 2_000_000});
  assert.deepEqual(parseBudget("at least 3m"), {min: 3_000_000});
  assert.deepEqual(parseBudget("not sure"), {});
  assert.deepEqual(parseBudget("5"), {}, "an amount below AED 1,000 is a mishearing");
  assert.deepEqual(parseBudget("50 billion"), {}, "an amount above the range is dropped");
});

test("property types, bedrooms and buy/rent are normalized or dropped", () => {
  assert.equal(normalizePropertyType("a flat"), "APARTMENT");
  assert.equal(normalizePropertyType("Townhouse"), "TOWNHOUSE");
  assert.equal(normalizePropertyType("penthouse"), "PENTHOUSE");
  assert.equal(normalizePropertyType("VILLA"), "VILLA");
  assert.equal(normalizePropertyType("castle"), undefined);
  assert.equal(normalizeBedrooms("studio"), "Studio");
  assert.equal(normalizeBedrooms("two bedrooms"), "2");
  assert.equal(normalizeBedrooms("2 or 3"), "2-3");
  assert.equal(normalizeBedrooms("5 or more"), "5+");
  assert.equal(normalizeBedrooms("not sure"), undefined);
  assert.equal(normalizeTransactionType("looking to rent"), "RENT");
  assert.equal(normalizeTransactionType("purchase"), "BUY");
  assert.equal(normalizeTransactionType("as an investment"), "INVEST");
});

test("each analysis field is validated on its own", () => {
  const requirements = requirementsFromAnalysis({
    transaction_type: "buy", preferred_location: "Dubai Marina", property_type: "apartment", bedrooms: "2", budget_text: "2 to 3 million",
    purpose: "investment", timeline: "within 3 months", financing: "mortgage", project_mentioned: "N/A", unknown_field: "ignored",
    budget_min: "abc",
  });
  assert.deepEqual(requirements, {
    transactionType: "BUY", preferredLocation: "Dubai Marina", propertyType: "APARTMENT", bedroomPreference: "2", budgetMin: 2_000_000, budgetMax: 3_000_000,
    purpose: "INVEST", timeline: "within 3 months", financing: "MORTGAGE",
  });
  assert.deepEqual(requirementsFromAnalysis({budget_min: 3_000_000, budget_max: 1_000_000, preferred_location: "x"}), {}, "a reversed budget and a one-letter area are both dropped");
  assert.deepEqual(requirementsFromAnalysis({preferred_location: "<script>".repeat(40)}).preferredLocation?.length, 160);
});

const emptyLead: LeadRequirementValues = {transactionType: "BUY", preferredLocation: null, propertyType: null, bedroomPreference: null, budgetMin: null, budgetMax: null};

test("only empty lead fields are filled; different answers become suggestions", () => {
  const plan = planRequirementWrites(
    {...emptyLead, preferredLocation: "JVC", budgetMax: 2_500_000},
    {transactionType: "RENT", preferredLocation: "Dubai Marina", propertyType: "VILLA", budgetMin: 1_000_000, budgetMax: 3_000_000, timeline: "soon"},
  );
  assert.deepEqual(plan.fill, {propertyType: "VILLA", budgetMin: 1_000_000});
  assert.deepEqual(plan.suggestions, [
    {field: "preferredLocation", currentValue: "JVC", suggestedValue: "Dubai Marina"},
    {field: "transactionType", currentValue: "BUY", suggestedValue: "RENT"},
    {field: "budgetMax", currentValue: "2500000", suggestedValue: "3000000"},
  ]);
  assert.deepEqual(plan.extras, [["Timeline", "soon"]]);
});

test("the same answer is neither filled nor suggested, and a budget pair never goes out of order", () => {
  const same = planRequirementWrites({...emptyLead, preferredLocation: "dubai marina"}, {preferredLocation: "Dubai Marina", transactionType: "BUY"});
  assert.deepEqual(same, {fill: {}, suggestions: [], extras: []});
  const disorder = planRequirementWrites({...emptyLead, budgetMax: 500_000}, {budgetMin: 900_000});
  assert.deepEqual(disorder.fill, {});
  assert.deepEqual(disorder.suggestions, [{field: "budgetMin", currentValue: null, suggestedValue: "900000"}]);
});

test("suggestion values are re-validated when accepted", () => {
  assert.equal(suggestionValue("budgetMin", "900000"), 900_000);
  assert.equal(suggestionValue("budgetMin", "-5"), null);
  assert.equal(suggestionValue("transactionType", "RENT"), "RENT");
  assert.equal(suggestionValue("transactionType", "SELL"), null);
  assert.equal(suggestionValue("propertyType", "villa"), "VILLA");
  assert.equal(suggestionValue("bedroomPreference", "x".repeat(41)), null);
});

test("provider analysis maps to an outcome", () => {
  const base = {call_status: "ended", duration_ms: 95_000};
  assert.equal(analysisFromProvider({...base, disconnection_reason: "dial_no_answer"}).outcome, "NO_ANSWER");
  assert.equal(analysisFromProvider({...base, disconnection_reason: "dial_busy"}).outcome, "BUSY");
  assert.equal(analysisFromProvider({...base, disconnection_reason: "voicemail_reached"}).outcome, "VOICEMAIL");
  assert.equal(analysisFromProvider({...base, disconnection_reason: "user_hangup", in_voicemail: true}).outcome, "VOICEMAIL");
  assert.equal(analysisFromProvider({call_status: "not_connected", disconnection_reason: "dial_failed"}).outcome, "FAILED");
  const callback = analysisFromProvider({...base, disconnection_reason: "user_hangup", custom_analysis_data: {outcome: "callback_requested", callback_time: "2026-12-02T16:30:00+04:00", callback_time_text: "tomorrow 4:30"}});
  assert.equal(callback.outcome, "CALLBACK_REQUESTED");
  assert.equal(callback.callbackAt, "2026-12-02T12:30:00.000Z");
  assert.equal(callback.durationSeconds, 95);
  assert.equal(analysisFromProvider({...base, custom_analysis_data: {callback_time: "tomorrow at four"}}).callbackAt, null, "a time without a date and offset is never guessed");
  assert.equal(analysisFromProvider({...base, custom_analysis_data: {property_type: "villa"}}).outcome, "REQUIREMENTS_CAPTURED");
  assert.equal(analysisFromProvider({...base, custom_analysis_data: {outcome: "Opted_Out"}}).outcome, "OPTED_OUT");
  assert.equal(analysisFromProvider({...base, custom_analysis_data: {}}).outcome, "WANTS_PERSON");
});

const settings = {...DEFAULT_AI_CALL_SETTINGS, enabled: true};
const now = dubai("2026-12-01T11:00:00");
const facts = (overrides: Partial<AiCallFacts> = {}, lead: Partial<AiCallFacts["lead"]> = {}): AiCallFacts => ({
  now, settings, rules, mode: "SIMULATED", suppressions: [], priorCalls: [], aiCallsToday: 0, aiMinutesThisMonth: 0, recentAiCallsToNumber: 0,
  lead: {createdAt: dubai("2026-12-01T10:20:00").toISOString(), status: "NEW", archived: false, firstResponseAt: null, assignedMembershipId: "m1", sourceId: "s1", number: "+971501234567", ...lead},
  ...overrides,
});

test("the AI never calls when a person responded, the lead moved on or the company said no", () => {
  assert.equal(aiCallBlocker(facts()), null);
  assert.equal(aiCallBlocker(facts({}, {firstResponseAt: now.toISOString()})), "RESPONDED");
  assert.equal(aiCallBlocker(facts({}, {status: "CONTACTED"})), "LEAD_CLOSED");
  assert.equal(aiCallBlocker(facts({}, {archived: true})), "LEAD_ARCHIVED");
  assert.equal(aiCallBlocker(facts({}, {assignedMembershipId: null})), "NO_ASSIGNEE");
  assert.equal(aiCallBlocker(facts({settings: {...settings, enabled: false}})), "DISABLED");
  assert.equal(aiCallBlocker(facts({settings: {...settings, membershipIds: ["m2"]}})), "AGENT_NOT_INCLUDED");
  assert.equal(aiCallBlocker(facts({settings: {...settings, leadSourceIds: ["s2"]}})), "SOURCE_NOT_ALLOWED");
  assert.equal(aiCallBlocker(facts({}, {createdAt: dubai("2026-11-30T09:00:00").toISOString()})), "TOO_OLD");
  assert.equal(aiCallBlocker(facts({}, {number: null})), "NO_NUMBER");
  assert.equal(aiCallBlocker(facts({mode: null})), "NOT_LIVE");
  assert.equal(aiCallBlocker(facts({recentAiCallsToNumber: 1})), "RECENTLY_CALLED");
  assert.equal(aiCallBlocker(facts({aiCallsToday: 20})), "DAILY_CAP");
  assert.equal(aiCallBlocker(facts({aiMinutesThisMonth: 300})), "MINUTE_CAP");
  assert.equal(aiCallBlocker(facts({suppressions: [{scope: "ALL", reason: "OPT_OUT", createdAt: "2026-11-01T00:00:00Z"}]})), "COMPLIANCE");
  assert.equal(aiCallBlocker(facts({}, {number: "+447700900123"})), "COMPLIANCE", "a country outside the allowed calling codes");
});

test("outside the calling hours the call waits instead of being skipped", () => {
  assert.deepEqual(decideAiCall(facts()), {action: "CALL", mode: "SIMULATED"});
  const evening = decideAiCall(facts({now: dubai("2026-12-01T19:00:00")}));
  assert.deepEqual(evening, {action: "DEFER", until: dubai("2026-12-02T09:00:00")});
});

const analysis = (overrides: Partial<ReturnType<typeof analysisFromProvider>>) => ({...analysisFromProvider({}), ...overrides});

test("a callback request becomes a follow-up at the lead's time, or soon when the time is unclear", () => {
  const plan = planOutcome({now, attempt: 1, settings, rules, lead: emptyLead, analysis: analysis({outcome: "CALLBACK_REQUESTED", callbackAt: dubai("2026-12-02T16:30:00").toISOString()})});
  assert.equal(plan.followUp?.dueAt.toISOString(), dubai("2026-12-02T16:30:00").toISOString());
  assert.match(plan.note, /Callback: 2026-12-02 16:30/);
  const unclear = planOutcome({now, attempt: 1, settings, rules, lead: emptyLead, analysis: analysis({outcome: "CALLBACK_REQUESTED", callbackAt: null, callbackText: "after Eid"})});
  assert.equal(unclear.callbackAt, null);
  assert.equal(unclear.followUp?.dueAt.getTime(), now.getTime() + 60_000);
  assert.match(unclear.notification.body, /after Eid/);
});

test("requirements are planned with the follow-up, and opt-outs suppress without a follow-up", () => {
  const captured = planOutcome({now, attempt: 1, settings, rules, lead: emptyLead, analysis: analysis({outcome: "REQUIREMENTS_CAPTURED", requirements: {propertyType: "VILLA", bedroomPreference: "4"}})});
  assert.deepEqual(captured.requirements?.fill, {propertyType: "VILLA", bedroomPreference: "4"});
  assert.ok(captured.followUp);
  assert.match(captured.note, /Property type: Villa \(filled\)/);
  const optOut = planOutcome({now, attempt: 1, settings, rules, lead: emptyLead, analysis: analysis({outcome: "OPTED_OUT", requirements: {propertyType: "VILLA"}})});
  assert.deepEqual(optOut.suppression, {scope: "ALL", reason: "OPT_OUT"});
  assert.equal(optOut.followUp, null);
  assert.equal(optOut.requirements, null, "nothing is written from a call where the lead asked not to be called");
  assert.deepEqual(planOutcome({now, attempt: 1, settings, rules, lead: emptyLead, analysis: analysis({outcome: "NOT_INTERESTED"})}).suppression, {scope: "MARKETING", reason: "OFFER_REJECTED"});
});

test("an unanswered first attempt is retried once, then the agent is asked to call", () => {
  const first = planOutcome({now, attempt: 1, settings, rules, lead: emptyLead, analysis: analysis({outcome: "NO_ANSWER"})});
  assert.equal(first.retryAt?.toISOString(), dubai("2026-12-01T12:00:00").toISOString());
  assert.equal(first.followUp, null);
  const late = planOutcome({now: dubai("2026-12-01T17:30:00"), attempt: 1, settings, rules, lead: emptyLead, analysis: analysis({outcome: "BUSY"})});
  assert.equal(late.retryAt?.toISOString(), dubai("2026-12-02T09:00:00").toISOString());
  const second = planOutcome({now, attempt: 2, settings, rules, lead: emptyLead, analysis: analysis({outcome: "VOICEMAIL"})});
  assert.equal(second.retryAt, null);
  assert.ok(second.followUp);
});

test("stored settings parse with defaults, and the live attestation must be the current version", () => {
  assert.deepEqual(settingsFrom(null), DEFAULT_AI_CALL_SETTINGS);
  const parsed = settingsFrom({enabled: true, delayMinutes: 45, leadSourceIds: "a, b,,c", membershipIds: "", liveAttestedAt: "2026-12-01T00:00:00Z", liveAttestationVersion: "old"});
  assert.deepEqual(parsed.leadSourceIds, ["a", "b", "c"]);
  assert.deepEqual(parsed.membershipIds, []);
  assert.equal(parsed.delayMinutes, 45);
  assert.equal(isLiveAttested(parsed), false);
  assert.equal(isLiveAttested({...parsed, liveAttestationVersion: AI_CALL_LIVE_ATTESTATION.version}), true);
});

test("Retell call_analyzed events carry the analysis for AI calls, never the transcript", async () => {
  const { retellAdapter } = await import("../src/modules/communications/providers/retell");
  const body = JSON.stringify({event: "call_analyzed", call: {
    call_id: "call_abc123", call_type: "phone_call", agent_id: "agent_xyz789", direction: "outbound", from_number: "+97142000000", to_number: "+971501234567",
    call_status: "ended", disconnection_reason: "user_hangup", start_timestamp: 1_764_590_000_000, end_timestamp: 1_764_590_095_000, duration_ms: 95_000,
    transcript: "Agent: Hello ... User: my email is private@example.test", recording_url: "https://example.test/recording.wav",
    metadata: {jobId: "00000000-0000-4000-8000-000000000001"},
    call_analysis: {call_summary: "Wants a villa.", in_voicemail: false, custom_analysis_data: {outcome: "requirements_captured", property_type: "villa"}},
  }});
  const [event] = retellAdapter.parseWebhook({rawBody: body, contentType: "application/json", signature: null, url: "https://app.example.test/x"});
  assert.equal(event.kind, "ANALYSIS");
  assert.equal(event.status, null);
  assert.deepEqual(event.analysis?.custom_analysis_data, {outcome: "requirements_captured", property_type: "villa"});
  assert.equal(JSON.stringify(event.analysis).includes("private@example.test"), false, "the transcript is never passed on");
  assert.equal(JSON.stringify(event.analysis).includes("recording"), false, "nor the recording URL");
  assert.equal(analysisFromProvider(event.analysis ?? {}).outcome, "REQUIREMENTS_CAPTURED");
  const [ended] = retellAdapter.parseWebhook({rawBody: body.replace("call_analyzed", "call_ended"), contentType: "application/json", signature: null, url: "https://app.example.test/x"});
  assert.equal(ended.analysis, null);
  assert.equal(ended.status, "COMPLETED");
});

test("a test call keeps only the analysis fields EstateOS reads, and shows them parsed", async () => {
  const { testResultJson, testResultView } = await import("../src/modules/ai-calls/server/test-result");
  const stored = testResultJson({
    call_status: "ended", disconnection_reason: "user_hangup", duration_ms: 64_000, call_summary: "Wants a 2 bedroom in JVC.", in_voicemail: false,
    transcript: "private words", recording_url: "https://example.test/r.wav", metadata: {jobId: "x"},
    custom_analysis_data: {outcome: "requirements_captured", preferred_location: "JVC", bedrooms: "2", nested: {a: 1}, notes: "x".repeat(900)},
  });
  assert.equal(stored.includes("private words") || stored.includes("recording") || stored.includes("nested"), false);
  assert.ok(stored.length <= 4000);
  const view = testResultView(stored);
  assert.equal(view?.outcome, "REQUIREMENTS_CAPTURED");
  assert.deepEqual(view?.requirements, {preferredLocation: "JVC", bedroomPreference: "2"});
  assert.equal(view?.durationSeconds, 64);
  assert.equal(String(view?.raw.notes).length, 500);
  assert.equal(testResultView(null), null);
  assert.equal(testResultView("not json"), null);
});

test("stored settings IDs come back in the dashed form the rest of EstateOS compares with", () => {
  const settings = settingsFrom({providerConnectionId: "A1B2C3D4E5F60718293A4B5C6D7E8F90", phoneLineId: "11112222333344445555666677778888",
    leadSourceIds: "aaaabbbbccccddddeeeeffff00001111, 12345678-1234-4234-8234-123456789abc", membershipIds: ["99998888777766665555444433332222"]});
  assert.equal(settings.providerConnectionId, "a1b2c3d4-e5f6-0718-293a-4b5c6d7e8f90");
  assert.equal(settings.phoneLineId, "11112222-3333-4444-5555-666677778888");
  assert.deepEqual(settings.leadSourceIds, ["aaaabbbb-cccc-dddd-eeee-ffff00001111", "12345678-1234-4234-8234-123456789abc"]);
  assert.deepEqual(settings.membershipIds, ["99998888-7777-6666-5555-444433332222"]);
});

test("reading a Retell call refuses a malformed call ID before any request", async () => {
  const { retellAdapter } = await import("../src/modules/communications/providers/retell");
  for (const id of ["", "call id with spaces", "../calls", "x".repeat(81)]) {
    assert.equal(await retellAdapter.readAiCallAnalysis!({externalAccountId: "agent_test123"}, "test-key-not-used", id), null);
  }
});

test("the AI calling checklist ticks each step and is ready only when all are done", () => {
  const ready: AiCallSetupFacts = {connection: {verified: true, hasAgentId: true, hasApiKey: true}, line: {activeAndConfirmed: true, sameConnection: true}, attested: true, https: true};
  const steps = aiCallSetupSteps(ready);
  assert.deepEqual(steps.map(step => step.key), ["connection", "agent", "apiKey", "line", "attested", "https"]);
  assert.ok(steps.every(step => step.done));
  const open = (facts: AiCallSetupFacts) => aiCallSetupSteps(facts).filter(step => !step.done).map(step => step.key);
  assert.deepEqual(open({...ready, connection: null}), ["connection", "agent", "apiKey"]);
  assert.deepEqual(open({...ready, connection: {verified: false, hasAgentId: true, hasApiKey: false}}), ["connection", "apiKey"]);
  assert.deepEqual(open({...ready, line: null}), ["line"]);
  assert.deepEqual(open({...ready, line: {activeAndConfirmed: false, sameConnection: true}}), ["line"]);
  assert.deepEqual(open({...ready, line: {activeAndConfirmed: true, sameConnection: false}}), ["line"]);
  assert.match(aiCallSetupSteps({...ready, line: {activeAndConfirmed: true, sameConnection: false}})[3].hint ?? "", /Link the line/);
  assert.deepEqual(open({...ready, attested: false, https: false}), ["attested", "https"]);
});

test("the Retell agent prompt keeps the call short and keeps every safety rule", () => {
  for (const rule of ["you are an AI assistant", "Never quote prices", "not to be called", "speak to a person", "not the person you asked for"]) assert.ok(RETELL_AGENT_PROMPT.includes(rule), rule);
  assert.match(RETELL_AGENT_PROMPT, /under three minutes/);
  for (const variable of ["{{agency_name}}", "{{first_name}}", "{{agent_reference}}", "{{current_time_local}}", "{{calling_hours}}", "{{known_location}}", "{{known_bedrooms}}", "{{known_budget}}"]) {
    assert.ok(RETELL_AGENT_PROMPT.includes(variable), variable);
  }
  assert.equal(RETELL_AGENT_SETTINGS.find(item => item.name === "Maximum call duration")?.value, "3 minutes");
  assert.equal(RETELL_AGENT_SETTINGS.find(item => item.name === "Begin message")?.value, "{{disclosure}}", "the AI disclosure is always spoken first");
  // The essential post-call fields alone are enough to fill the lead's requirements.
  const essential = new Set(RETELL_POST_CALL_FIELDS.filter(field => field.essential).map(field => field.name));
  for (const name of ["outcome", "transaction_type", "preferred_location", "bedrooms", "budget_text", "summary", "callback_time"]) assert.ok(essential.has(name), name);
  const answers: Record<string, unknown> = {outcome: "requirements_captured", transaction_type: "buy", preferred_location: "Dubai Marina", bedrooms: "two", budget_text: "2 to 3 million",
    summary: "Wants a two-bed in Dubai Marina."};
  assert.ok(Object.keys(answers).every(name => essential.has(name)));
  const analysis = analysisFromProvider({call_status: "ended", disconnection_reason: "agent_hangup", duration_ms: 150_000, custom_analysis_data: answers});
  assert.equal(analysis.outcome, "REQUIREMENTS_CAPTURED");
  assert.deepEqual(analysis.requirements, {transactionType: "BUY", preferredLocation: "Dubai Marina", bedroomPreference: "2", budgetMin: 2_000_000, budgetMax: 3_000_000});
});

test("a misheard \"2 BHK\" (\"two PSK\") is bedrooms, never a project", () => {
  // The 2026-12-21 UAE test call: Retell wrote "2 BHK" as "two PSK" and put "PSK" in project_mentioned.
  assert.deepEqual(requirementsFromAnalysis({transaction_type: "buy", preferred_location: "Dubai Marina", project_mentioned: "two PSK"}),
    {transactionType: "BUY", preferredLocation: "Dubai Marina", bedroomPreference: "2"});
  assert.deepEqual(requirementsFromAnalysis({project_mentioned: "PSK"}), {}, "a lone mishearing is dropped");
  for (const heard of ["2 BHK", "2 bhk", "2 B H K", "2 BSK", "2 PHK"]) assert.equal(requirementsFromAnalysis({project_mentioned: heard}).bedroomPreference, "2", heard);
  assert.equal(requirementsFromAnalysis({bedrooms: "3", project_mentioned: "2 BHK"}).bedroomPreference, "3", "the bedrooms field wins");
  assert.equal(normalizeBedrooms("two PSK"), "2");
  assert.deepEqual(requirementsFromAnalysis({project_mentioned: "Marina Gate"}), {projectMentioned: "Marina Gate"}, "a real project name is kept");
});

test("what the client said is summed up in one line", () => {
  assert.equal(describeRequirements({transactionType: "BUY", preferredLocation: "Dubai Marina", bedroomPreference: "2", propertyType: "APARTMENT", budgetMin: 2_000_000, budgetMax: 2_500_000}),
    "Buy · Dubai Marina · 2 bedrooms · Apartment · AED 2M-2.5M");
  assert.equal(describeRequirements({transactionType: "RENT", bedroomPreference: "1", budgetMax: 90_000}), "Rent · 1 bedroom · Up to AED 90K");
  assert.equal(describeRequirements({bedroomPreference: "Studio", budgetMin: 800_000, budgetMax: 800_000, financing: "CASH"}), "Studio · AED 800K · Cash");
  assert.equal(describeRequirements({}), "");
});

test("the agent's notification says what the client told the AI", () => {
  const captured = planOutcome({now, attempt: 1, settings, rules, lead: emptyLead,
    analysis: analysis({outcome: "REQUIREMENTS_CAPTURED", requirements: {transactionType: "BUY", preferredLocation: "Dubai Marina", bedroomPreference: "2"}})});
  assert.equal(captured.notification.body, "The client said: Buy · Dubai Marina · 2 bedrooms.");
  const differs = planOutcome({now, attempt: 1, settings, rules, lead: {...emptyLead, preferredLocation: "JVC"},
    analysis: analysis({outcome: "REQUIREMENTS_CAPTURED", requirements: {preferredLocation: "Dubai Marina"}})});
  assert.match(differs.notification.body, /The client said: Dubai Marina\. Some answers differ from the lead/);
  const confused = planOutcome({now, attempt: 1, settings, rules, lead: emptyLead, analysis: analysis({outcome: "WANTS_PERSON"})});
  assert.equal(confused.urgent, true);
  assert.match(confused.notification.body, /Call the lead now/);
  const callback = planOutcome({now, attempt: 1, settings, rules, lead: emptyLead,
    analysis: analysis({outcome: "CALLBACK_REQUESTED", callbackText: "tomorrow", requirements: {preferredLocation: "JVC"}})});
  assert.match(callback.notification.body, /The client said: JVC\./);
  assert.ok(captured.notification.body.length <= 500);
});

test("the member who placed a test call is told what the AI captured", async () => {
  const { testNotification } = await import("../src/modules/ai-calls/server/test-result");
  assert.deepEqual(testNotification({call_status: "ended", disconnection_reason: "agent_hangup", duration_ms: 35_000,
    custom_analysis_data: {outcome: "requirements_captured", transaction_type: "buy", preferred_location: "Dubai Marina", project_mentioned: "two PSK"}}),
    {title: "AI test call: requirements captured", body: "The client said: Buy · Dubai Marina · 2 bedrooms."});
  assert.equal(testNotification({call_status: "not_connected", disconnection_reason: "invalid_destination"}).title, "AI test call: call failed");
});

test("the prompt handles mishearings and hands over to the agent instead of hanging up", () => {
  for (const text of ["BHK", "PSK", "two-bedroom", "will contact you shortly", "Never end the call because an answer was unexpected", "ask them to confirm"]) {
    assert.ok(RETELL_AGENT_PROMPT.includes(text), text);
  }
  assert.match(RETELL_END_CALL_DESCRIPTION, /Never use it while a question is waiting/);
  assert.match(RETELL_AGENT_SETTINGS.find(item => item.name === "Boosted keywords")?.value ?? "", /BHK/);
  assert.match(RETELL_POST_CALL_FIELDS.find(field => field.name === "project_mentioned")?.type ?? "", /Never bedroom words/);
  assert.match(RETELL_POST_CALL_FIELDS.find(field => field.name === "outcome")?.type ?? "", /could not follow the caller/);
});

test("a connected call where the client never spoke is no answer, so it is retried, never \"not interested\"", async () => {
  const { retellAdapter } = await import("../src/modules/communications/providers/retell");
  // The 2026-12-21 1:41 PM call: answered silently, ended on inactivity, and Retell's model labelled it not_interested.
  const silent = (extra: Record<string, unknown> = {}) => JSON.stringify({event: "call_analyzed", call: {
    call_id: "call_silent1", call_type: "phone_call", agent_id: "agent_xyz789", direction: "outbound", call_status: "ended", disconnection_reason: "inactivity",
    start_timestamp: 1_764_590_000_000, end_timestamp: 1_764_590_040_000, duration_ms: 40_000,
    transcript_object: [{role: "agent", content: "Hi, this is the virtual assistant."}, {role: "agent", content: "Faza, is now a good time?"}],
    call_analysis: {call_summary: "The user did not respond.", custom_analysis_data: {outcome: "not_interested", summary: "The user did not respond."}}, ...extra,
  }});
  const parse = (body: string) => retellAdapter.parseWebhook({rawBody: body, contentType: "application/json", signature: null, url: "https://app.example.test/x"})[0];
  const event = parse(silent());
  assert.equal(event.analysis?.caller_spoke, false);
  assert.equal(JSON.stringify(event.analysis).includes("good time"), false, "only the yes/no is kept, never the words");
  assert.equal(analysisFromProvider(event.analysis ?? {}).outcome, "NO_ANSWER");
  const plan = planOutcome({now, attempt: 1, settings, rules, lead: emptyLead, analysis: analysisFromProvider(event.analysis ?? {})});
  assert.ok(plan.retryAt, "the AI tries again");
  assert.equal(plan.suppression, null, "the number is not put on any do-not-call list");

  // A caller who did speak keeps the AI's outcome.
  const spoke = parse(silent({transcript_object: [{role: "agent", content: "Hi"}, {role: "user", content: "Not interested, thanks."}], disconnection_reason: "agent_hangup"}));
  assert.equal(spoke.analysis?.caller_spoke, true);
  assert.equal(analysisFromProvider(spoke.analysis ?? {}).outcome, "NOT_INTERESTED");
  // No transcript at all: an inactivity ending with nothing captured is still no answer.
  assert.equal(analysisFromProvider({call_status: "ended", disconnection_reason: "inactivity", custom_analysis_data: {outcome: "not_interested"}}).outcome, "NO_ANSWER");
  assert.equal(analysisFromProvider({call_status: "ended", disconnection_reason: "inactivity", caller_spoke: true, custom_analysis_data: {outcome: "not_interested"}}).outcome, "NOT_INTERESTED");
});

test("the call opens with a greeting, the client's name and the company, and names the agent clearly", async () => {
  const { agentReference, buildOpeningLine, DEFAULT_OPENING_LINE, LEGACY_OPENING_LINE, namingVariables, spokenAgencyName, timeGreeting } = await import("../src/modules/ai-calls/opening");
  assert.equal(spokenAgencyName("Demo Realty (Sample Data)"), "Demo Realty", "bracketed notes are not read out");
  assert.equal(timeGreeting(dubai("2026-12-21T09:30:00"), "Asia/Dubai"), "Good morning");
  assert.equal(timeGreeting(dubai("2026-12-21T13:41:00"), "Asia/Dubai"), "Good afternoon");
  assert.equal(timeGreeting(dubai("2026-12-21T18:05:00"), "Asia/Dubai"), "Good evening");
  assert.equal(agentReference("Sara", "Demo Realty"), "our agent Sara from Demo Realty");
  assert.equal(agentReference("", "Demo Realty"), "one of our agents from Demo Realty");
  const values = {greeting: "Good afternoon", firstName: "Rahul", agency: "Demo Realty", agentName: "Sara"};
  assert.equal(buildOpeningLine(DEFAULT_OPENING_LINE, values), "Good afternoon Rahul, this is the virtual assistant, an AI, calling from Demo Realty about the property enquiry you sent us.");
  assert.equal(buildOpeningLine(DEFAULT_OPENING_LINE, {...values, firstName: ""}), "Good afternoon, this is the virtual assistant, an AI, calling from Demo Realty about the property enquiry you sent us.", "no stray space before the comma");
  assert.equal(buildOpeningLine(LEGACY_OPENING_LINE, values), buildOpeningLine(DEFAULT_OPENING_LINE, values), "the first default text gets the new opening");
  assert.equal(buildOpeningLine("Hello {{first_name}}, I am an AI assistant for {{agency_name}}. {{agent_name}} asked me to call.", values), "Hello Rahul, I am an AI assistant for Demo Realty. Sara asked me to call.");
  const sent = namingVariables({now: dubai("2026-12-21T13:41:00"), timeZone: "Asia/Dubai", organizationName: "Demo Realty (Sample Data)", clientFirstName: "Faza", agentFirstName: "Sara", openingLine: LEGACY_OPENING_LINE});
  assert.deepEqual(sent, {greeting: "Good afternoon", agency_name: "Demo Realty", agent_name: "Sara", agent_reference: "our agent Sara from Demo Realty",
    disclosure: "Good afternoon Faza, this is the virtual assistant, an AI, calling from Demo Realty about the property enquiry you sent us."});
  assert.equal(settingsFrom({disclosureText: LEGACY_OPENING_LINE}).disclosureText, DEFAULT_OPENING_LINE);
  assert.ok(/\bAI\b/.test(DEFAULT_OPENING_LINE), "the default still says it is an AI");
  assert.match(RETELL_AGENT_PROMPT, /Our agent Sara from \{\{agency_name\}\} will contact you shortly/);
});

test("connecting a UAE SIP line: numbers, server addresses and the confirmation are checked", async () => {
  const { normalizeSipServer, normalizeUaeLineNumber, sipLineSchema } = await import("../src/modules/ai-calls/sip-line");
  assert.equal(normalizeUaeLineNumber("+971 4 123 4567"), "+97141234567");
  assert.equal(normalizeUaeLineNumber("+971 50 332 4868"), "+971503324868");
  assert.equal(normalizeUaeLineNumber("+1 865 464 9083"), null, "the calling line must be a UAE number");
  for (const [given, expected] of [["sip.du.ae", "sip.du.ae"], ["SIP:Trunk.Example.ae:5060", "trunk.example.ae:5060"], ["sips:user@sip.example.ae;transport=tls", "sip.example.ae"],
    ["185.12.34.56:5061", "185.12.34.56:5061"]] as const) assert.equal(normalizeSipServer(given), expected, given);
  for (const bad of ["localhost", "10.0.0.5", "192.168.1.10:5060", "127.0.0.1", "172.20.1.1", "sip.example.ae:70000", "not a host", "1234", "pbx.local", "999.1.1.1"]) {
    assert.equal(normalizeSipServer(bad), null, bad);
  }
  const valid = {phoneNumber: "+971 4 123 4567", sipServer: "sip.example.ae", username: "acme", password: " p@ss word ", registered: true};
  const parsed = sipLineSchema.parse(valid);
  assert.deepEqual(parsed, {phoneNumber: "+97141234567", sipServer: "sip.example.ae", username: "acme", password: " p@ss word ", transport: "TCP", registered: true}, "the password is kept exactly as typed");
  assert.equal(sipLineSchema.safeParse({...valid, registered: false}).success, false, "the company must confirm the number is registered to it");
  assert.equal(sipLineSchema.safeParse({...valid, phoneNumber: "+18654649083"}).success, false);
  assert.equal(sipLineSchema.safeParse({...valid, username: "two words"}).success, false);
  assert.equal(sipLineSchema.safeParse({...valid, transport: "WS"}).success, false);
  assert.equal(sipLineSchema.safeParse({...valid, extra: 1}).success, false, "unknown fields are refused");
});

test("the Retell request binds the company agent and UAE-only calls; errors never show the password", async () => {
  const { retellSipLineRequest, sipLineFailure, sipLineSchema } = await import("../src/modules/ai-calls/sip-line");
  const input = sipLineSchema.parse({phoneNumber: "+97141234567", sipServer: "sip.example.ae", username: "acme", password: "Secr3t!", transport: "TLS", registered: true});
  assert.deepEqual(retellSipLineRequest(input, "agent_abc123", "EstateOS · Demo Realty"), {
    phone_number: "+97141234567", termination_uri: "sip.example.ae", sip_trunk_auth_username: "acme", sip_trunk_auth_password: "Secr3t!", transport: "TLS",
    nickname: "EstateOS · Demo Realty", outbound_agents: [{agent_id: "agent_abc123", weight: 1}], allowed_outbound_country_list: ["AE"],
  });
  assert.equal(sipLineFailure(400, "Phone number already exists.", "x").reason, "ALREADY_ELSEWHERE");
  assert.equal(sipLineFailure(401, "bad key", "x").reason, "NOT_AUTHORIZED");
  assert.equal(sipLineFailure(undefined, "socket hang up", "x").reason, "UNAVAILABLE");
  const rejected = sipLineFailure(422, "Invalid termination_uri for password Secr3t!", "Secr3t!");
  assert.equal(rejected.reason, "REJECTED");
  assert.equal(rejected.message.includes("Secr3t!"), false, "a provider message echoing the password is masked");
});

test("the Retell adapter imports a new line, updates one it already holds, and reports another account's number", async () => {
  const { retellAdapter } = await import("../src/modules/communications/providers/retell");
  const { ProviderRequestError } = await import("../src/modules/communications/providers/types");
  const original = globalThis.fetch;
  const seen: Array<{method: string; path: string; body: Record<string, unknown> | null}> = [];
  const respond = (handler: (method: string, path: string) => {status: number; body: unknown}) => {
    globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
      const method = init?.method ?? "GET";
      seen.push({method, path: url.pathname, body: init?.body ? JSON.parse(String(init.body)) as Record<string, unknown> : null});
      const {status, body} = handler(method, url.pathname);
      return new Response(JSON.stringify(body), {status, headers: {"content-type": "application/json"}});
    }) as typeof fetch;
  };
  const request = {phoneNumber: "+97141234567", sipServer: "sip.example.ae", username: "acme", password: "Secr3t!", transport: "TCP" as const, nickname: "EstateOS · Demo Realty"};
  const account = {externalAccountId: "agent_abc123"};
  try {
    respond(() => ({status: 201, body: {phone_number: "+97141234567"}}));
    assert.deepEqual(await retellAdapter.connectSipLine!(account, "key_test", request), {created: true});
    assert.equal(seen.at(-1)?.path, "/import-phone-number");
    assert.equal(seen.at(-1)?.body?.sip_trunk_auth_password, "Secr3t!");

    // Already on this Retell account: the line's server, login and agent are updated instead.
    seen.length = 0;
    respond((method, path) => path === "/import-phone-number" ? {status: 400, body: {message: "Phone number already exists."}} : {status: 200, body: {phone_number: "+97141234567"}});
    assert.deepEqual(await retellAdapter.connectSipLine!(account, "key_test", request), {created: false});
    const update = seen.find(item => item.method === "PATCH");
    assert.ok(update && update.path.startsWith("/update-phone-number/"), JSON.stringify(seen.map(item => item.path)));
    assert.equal(update.body?.auth_password, "Secr3t!");
    assert.deepEqual(update.body?.outbound_agents, [{agent_id: "agent_abc123", weight: 1}]);

    // Held by another Retell account or workspace: the first refusal is reported, without the password.
    respond((method, path) => path === "/import-phone-number" ? {status: 400, body: {message: "Phone number already exists."}} : {status: 404, body: {message: "Not found"}});
    await assert.rejects(retellAdapter.connectSipLine!(account, "key_test", request), (error: unknown) =>
      error instanceof ProviderRequestError && error.status === 400 && /already exists/.test(error.message) && !error.message.includes("Secr3t!"));
    await assert.rejects(retellAdapter.connectSipLine!({externalAccountId: null}, "key_test", request), /agent ID/);
  } finally {
    globalThis.fetch = original;
  }
});

test("a Twilio SIP address is refused for a UAE line, with the reason", async () => {
  const { isTwilioSipServer, sipLineSchema, TWILIO_SIP_MESSAGE } = await import("../src/modules/ai-calls/sip-line");
  for (const server of ["retell-faza-ai-connection.pstn.twilio.com", "sip:example.pstn.twilio.com:5060", "EXAMPLE.SIP.TWILIO.COM"]) assert.equal(isTwilioSipServer(server), true, server);
  for (const server of ["sip.du.ae", "trunk.etisalat.ae:5060", "twilio.com.example.ae", "185.12.34.56"]) assert.equal(isTwilioSipServer(server), false, server);
  const result = sipLineSchema.safeParse({phoneNumber: "+971503324868", sipServer: "retell-faza-ai-connection.pstn.twilio.com", username: "u", password: "p", registered: true});
  assert.equal(result.success, false);
  assert.ok(!result.success && result.error.issues.some(issue => issue.message === TWILIO_SIP_MESSAGE && issue.path[0] === "sipServer"));
});
