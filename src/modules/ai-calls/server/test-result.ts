import { analysisFromProvider, type AiCallAnalysis } from "../analysis";
import { AI_CALL_OUTCOME_LABELS } from "../model";
import { describeRequirements } from "../requirements";

/*
 * A test call's stored result: only the post-call fields EstateOS reads (the same ones a real AI call
 * uses), never the transcript or the recording address. Parsed again when shown.
 */

const KEPT = ["call_status", "disconnection_reason", "duration_ms", "call_summary", "in_voicemail", "caller_spoke"] as const;

export function testResultJson(analysis: Record<string, unknown>): string {
  const kept: Record<string, unknown> = {};
  for (const key of KEPT) if (analysis[key] !== undefined) kept[key] = analysis[key];
  const custom = analysis.custom_analysis_data && typeof analysis.custom_analysis_data === "object" ? analysis.custom_analysis_data as Record<string, unknown> : {};
  kept.custom_analysis_data = Object.fromEntries(Object.entries(custom).filter(([, value]) => ["string", "number", "boolean"].includes(typeof value))
    .map(([key, value]) => [key.slice(0, 40), typeof value === "string" ? value.slice(0, 500) : value]));
  let json = JSON.stringify(kept);
  if (json.length > 4000) json = JSON.stringify({...kept, call_summary: null, custom_analysis_data: {}}).slice(0, 4000);
  return json;
}

/** The test call's result as the settings page shows it, or null while Retell has not sent it. */
export function testResultView(resultJson: string | null | undefined): (AiCallAnalysis & {raw: Record<string, unknown>}) | null {
  if (!resultJson) return null;
  try {
    const payload = JSON.parse(resultJson) as Record<string, unknown>;
    const custom = (payload.custom_analysis_data ?? {}) as Record<string, unknown>;
    return {...analysisFromProvider(payload), raw: custom};
  } catch { return null; }
}

/** The notification for the member who placed a test call: what the AI captured, in one line. */
export function testNotification(analysis: Record<string, unknown>): {title: string; body: string} {
  const result = analysisFromProvider(analysis);
  const said = describeRequirements(result.requirements);
  const body = said ? `The client said: ${said}.` : result.callbackText ? `Callback: "${result.callbackText}".` : result.summary ?? "Open the AI follow-up calls settings for the result.";
  return {title: `AI test call: ${AI_CALL_OUTCOME_LABELS[result.outcome].toLowerCase()}`.slice(0, 160), body: body.slice(0, 500)};
}
