import { analysisFromProvider, type AiCallAnalysis } from "../analysis";

/*
 * A test call's stored result: only the post-call fields EstateOS reads (the same ones a real AI call
 * uses), never the transcript or the recording address. Parsed again when shown.
 */

const KEPT = ["call_status", "disconnection_reason", "duration_ms", "call_summary", "in_voicemail"] as const;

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
