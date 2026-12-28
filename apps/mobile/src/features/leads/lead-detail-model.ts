import { canChangeLeadStage, formatLeadDate, LEAD_CHANNEL_LABELS, leadStageChoice, type LeadStageChoice, type LeadStageOption } from "@estateos/shared/leads";
import type { MobileLeadDetail } from "@estateos/shared/mobile";

/*
 * What Lead detail shows (03 Lead detail in DESIGN_SPEC.md), from GET /api/mobile/leads/[leadId].
 * Pure, so tests cover it without rendering. The server checks every change again.
 */

type Lead = MobileLeadDetail["lead"];

/** The stage choice for this lead, as the web's pipeline control builds it. */
export function stageChoiceFor(data: MobileLeadDetail): LeadStageChoice {
  return leadStageChoice({
    status: data.lead.status,
    pipelineId: data.lead.pipelineId,
    pipelineStageId: data.lead.pipelineStageId,
    archivedAt: data.lead.archivedAt,
  }, data.pipelines.map(pipeline => ({
    id: pipeline.id,
    isDefault: pipeline.isDefault,
    stages: pipeline.stages.map(stage => ({ id: stage.id, name: stage.name, position: stage.position, status: stage.status as LeadStageOption["status"] })),
  })));
}

export interface PipelineView {
  /** The path to a sale (Lost is not a step): the progress bar's segments. */
  steps: { name: string; done: boolean }[];
  /** The next step, for "Move to …"; null at the end, or when the stage cannot change. */
  next: LeadStageOption | null;
  /** The Lost option, for "Mark as Lost"; null when the stage cannot change. */
  lost: LeadStageOption | null;
}

export function pipelineView(choice: LeadStageChoice): PipelineView {
  const path = choice.options.filter(option => option.status !== "LOST" && option.status !== "CONVERTED");
  const current = path.findIndex(option => option.selected);
  const open = canChangeLeadStage(choice);
  return {
    steps: path.map((option, index) => ({ name: option.name, done: current >= 0 && index <= current })),
    next: open && current >= 0 ? path[current + 1] ?? null : null,
    lost: open ? choice.options.find(option => option.status === "LOST") ?? null : null,
  };
}

/** "Viewing Completed · Urgent": the stage, and Urgent in red when it is. */
export const isUrgent = (lead: Pick<Lead, "priority">) => lead.priority === "URGENT";

const TRANSACTIONS = { BUY: "Buy", RENT: "Rent", INVEST: "Invest" } as const;

/** "3-bed townhouse", "Studio apartment", "Townhouse"; else what the lead wrote. */
export function lookingFor(lead: Pick<Lead, "bedrooms" | "propertyType" | "propertyInterest">) {
  const type = lead.propertyType?.trim().toLowerCase() ?? null;
  const beds = lead.bedrooms?.trim() ?? null;
  if (type && beds && /^studio$/i.test(beds)) return `Studio ${type}`;
  if (type && beds && /^\d+\+?$/.test(beds)) return `${beds}-bed ${type}`;
  if (type) return type.charAt(0).toUpperCase() + type.slice(1);
  return lead.propertyInterest?.trim() || null;
}

/** REQUIREMENTS rows, in the design's order; "None" where nothing is recorded. */
export function requirementRows(lead: Lead) {
  return [
    { label: "Budget", value: lead.budgetShort ?? lead.budget ?? "None" },
    { label: "Looking for", value: lookingFor(lead) ?? "None" },
    { label: "Transaction", value: lead.transactionType ? TRANSACTIONS[lead.transactionType] : "None" },
    { label: "Location", value: lead.preferredLocation ?? "None" },
  ];
}

export const LANGUAGES: Record<string, string> = {
  en: "English", ar: "Arabic", hi: "Hindi", ur: "Urdu", ru: "Russian", fr: "French", de: "German", zh: "Chinese", es: "Spanish", fa: "Persian", tl: "Filipino", it: "Italian",
};

/** "Arabic" for "ar"; a name the team typed stays as written. */
export function languageName(value: string | null) {
  if (!value) return null;
  return LANGUAGES[value.trim().toLowerCase()] ?? value;
}

const ACTIVITY_DAY = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Dubai", day: "numeric", month: "short" });
const ACTIVITY_TIME = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Dubai", hour: "numeric", minute: "2-digit", hour12: true });

/** "7 Dec, 10:44 AM" in Dubai (the app shows 12-hour times everywhere). */
export function activityWhen(value: string) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  return `${ACTIVITY_DAY.format(date)}, ${ACTIVITY_TIME.format(date).replace(/\s+/g, " ")}`;
}

/** ACTIVITY rows: a note shows its words in quotes; everything else its title. */
export function activityRows(timeline: MobileLeadDetail["timeline"], limit = 10) {
  return timeline.slice(0, limit).map(entry => {
    const note = entry.note?.trim();
    const isNote = entry.kind === "LEAD_NOTE_ADDED";
    return {
      id: entry.id,
      title: isNote && note ? `“${note}”` : entry.title,
      meta: [isNote ? "Note" : null, activityWhen(entry.createdAt), entry.actor].filter(Boolean).join(" · "),
    };
  });
}

/** "Lead created 17 Nov 2026 · Added by hand". */
export function createdFooter(lead: Pick<Lead, "createdAt" | "channel" | "source">) {
  const how = lead.channel ? LEAD_CHANNEL_LABELS[lead.channel] : lead.source;
  return [`Lead created ${formatLeadDate(lead.createdAt)}`, how].filter(Boolean).join(" · ");
}
