import "server-only";

import { read, write } from "@/modules/communications/server/http";
import { decideRequirementSuggestion, getLeadAiCall, markLeadHandling, simulateAiCallResult, startSimulatedCallNow } from "./lead";
import { getAiCallSettingsView, saveAiCallSettings, setAiCallLiveAttestation } from "./settings";
import { connectSipLine } from "./sip-line";
import { checkRetellCall, placeAiTestCall } from "./test-call";

/*
 * AI calling endpoints (docs/AI_CALLING_AGENT_PLAN.md#interface), on the communication
 * endpoints' rules: reads need a verified session; mutations need same-origin, the CSRF
 * token and the company header matching the session's company.
 */

export const aiCallSettingsResponse = (request: Request) => read(request, "ai_calls.settings", context => getAiCallSettingsView(context));
export const saveAiCallSettingsResponse = (request: Request) => write(request, "ai_calls.settings.save", saveAiCallSettings);
export const aiCallAttestationResponse = (request: Request) => write(request, "ai_calls.attestation", setAiCallLiveAttestation);
export const leadAiCallResponse = (request: Request, leadId: string) => read(request, "ai_calls.lead", context => getLeadAiCall(context, leadId));
export const leadHandlingResponse = (request: Request, leadId: string) => write(request, "ai_calls.lead.handling", context => markLeadHandling(context, leadId));
export const leadSuggestionResponse = (request: Request, leadId: string) => write(request, "ai_calls.lead.suggestion", (context, body) => decideRequirementSuggestion(context, leadId, body));
export const leadSimulateResponse = (request: Request, leadId: string) => write(request, "ai_calls.lead.simulate", (context, body) => simulateAiCallResult(context, leadId, body));
export const leadSimulateStartResponse = (request: Request, leadId: string) => write(request, "ai_calls.lead.simulate_start", context => startSimulatedCallNow(context, leadId));
export const aiTestCallResponse = (request: Request) => write(request, "ai_calls.test_call", placeAiTestCall);
export const aiCheckCallResponse = (request: Request) => write(request, "ai_calls.check_call", checkRetellCall);
export const aiSipLineResponse = (request: Request) => write(request, "ai_calls.sip_line", connectSipLine);
