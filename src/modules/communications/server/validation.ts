import "server-only";

import { z } from "zod";
import { WorkspaceError } from "@/modules/organizations/server/errors";
import { isTimeZone } from "../compliance";
import { CALL_OUTCOMES, SUPPRESSION_REASONS, SUPPRESSION_SCOPES } from "../model";

export { idSchema, logCallSchema, type LogCallInput } from "../call-input";

/** Parses with the first problem as the message (shown next to the form). */
export function parseInput<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (result.success) return result.data;
  const issue = result.error.issues[0];
  const custom = issue?.code === "custom" && issue.message ? issue.message : null;
  throw new WorkspaceError("VALIDATION_ERROR", 400, custom ?? "Check the supplied details and try again.");
}

export const updateCallSchema = z.strictObject({
  expectedRevision: z.number().int().min(1),
  outcome: z.enum(CALL_OUTCOMES).nullable(),
  notes: z.string().trim().max(4000).nullable().transform(value => value || null),
  followUpRequired: z.boolean(),
});

export const callListSchema = z.strictObject({
  offset: z.coerce.number().int().min(0).max(10_000).default(0),
});

const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use the 24-hour HH:MM format.");
const optionalText = (max: number) => z.string().trim().max(max).nullable().default(null).transform(value => value || null);

export const settingsSchema = z.strictObject({
  expectedRevision: z.number().int().min(0),
  timeZone: z.string().refine(isTimeZone, "Choose a valid timezone, for example Asia/Dubai."),
  callingWindowStart: clock,
  callingWindowEnd: clock,
  maxCallsPerContactPerDay: z.number().int().min(1).max(10),
  telemarketingEnabled: z.boolean(),
  telemarketingApprovalReference: optionalText(120),
  marketingWindowStart: clock,
  marketingWindowEnd: clock,
  marketingMaxCallsPerDay: z.number().int().min(0).max(1),
  marketingMaxUnansweredPerWeek: z.number().int().min(0).max(2),
  allowedCallingCodes: z.string().trim().regex(/^[1-9]\d{0,3}(,[1-9]\d{0,3}){0,9}$/, "List calling codes without +, separated by commas (for example 971)."),
  maxConcurrentLiveCalls: z.number().int().min(1).max(50),
  maxLiveCallsPerAgentPerDay: z.number().int().min(1).max(500),
  recordingEnabled: z.boolean(),
  recordingNoticeText: optionalText(1000),
  recordingLegalBasis: optionalText(500),
  retentionDays: z.number().int().min(1).max(3650),
  aiAnalysisEnabled: z.boolean(),
}).superRefine((value, context) => {
  const fail = (message: string) => context.addIssue({code: "custom", message});
  if (value.callingWindowStart >= value.callingWindowEnd) fail("Calling hours must end after they start, on the same day.");
  if (value.marketingWindowStart < "09:00" || value.marketingWindowEnd > "18:00" || value.marketingWindowStart >= value.marketingWindowEnd) fail("Marketing hours must fall within 09:00-18:00 and end after they start.");
  if (value.telemarketingEnabled && (value.telemarketingApprovalReference?.length ?? 0) < 3) fail("Enter the company's TDRA telemarketing approval reference before enabling marketing calls.");
  if (value.recordingEnabled && ((value.recordingNoticeText?.length ?? 0) < 20 || (value.recordingLegalBasis?.length ?? 0) < 5)) fail("Recording needs the notice read to callers (at least 20 characters) and the legal basis.");
});

export const suppressionSchema = z.strictObject({
  number: z.string().trim().min(5).max(32),
  scope: z.enum(SUPPRESSION_SCOPES),
  reason: z.enum(SUPPRESSION_REASONS),
  note: optionalText(500),
});

export const withdrawSchema = z.strictObject({reason: z.string().trim().min(3).max(500)});
