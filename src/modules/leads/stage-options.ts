import { leadStatusLabels, leadStatusOptions } from "./status";
import { leadStatuses, type LeadPipeline, type LeadRecord, type LeadStatus } from "./types";

/** Final stages: a lead there keeps its history, and its stage no longer changes. */
export const closedLeadStatuses: readonly LeadStatus[] = ["WON", "LOST", "CONVERTED"];

export const isLeadStatus = (value: unknown): value is LeadStatus => (leadStatuses as readonly unknown[]).includes(value);

export interface LeadStageOption {
  /** A pipeline stage ID, or the status itself when the lead has no pipeline stages. */
  id: string;
  name: string;
  status: LeadStatus;
  selected: boolean;
}

export interface LeadStageChoice {
  options: LeadStageOption[];
  /** Linked leads move by stage ID; legacy leads join their default pipeline through a status change. */
  usesStageIds: boolean;
  /** Won, lost or converted. */
  closed: boolean;
  archived: boolean;
}

type StageLead = Pick<LeadRecord, "status" | "pipelineId" | "pipelineStageId" | "archivedAt">;
type StagePipeline = Pick<LeadPipeline, "id" | "isDefault"> & {
  stages: readonly Pick<LeadPipeline["stages"][number], "id" | "name" | "position" | "status">[];
};

/**
 * The stages a member can move a lead to, as the web's pipeline control and the mobile app
 * both show them. The server re-checks every move.
 */
export function leadStageChoice(lead: StageLead, pipelines: readonly StagePipeline[] = []): LeadStageChoice {
  const pipeline = pipelines.find(entry => entry.id === lead.pipelineId) ?? (!lead.pipelineId ? pipelines.find(entry => entry.isDefault) : undefined);
  const stages = (pipeline?.stages ?? [])
    .filter(stage => isLeadStatus(stage.status))
    .slice()
    .sort((a, b) => a.position - b.position);
  const options: LeadStageOption[] = stages.length
    ? stages.map(stage => ({
      id: stage.id,
      name: stage.name,
      status: stage.status as LeadStatus,
      selected: stage.id === lead.pipelineStageId
        || (!lead.pipelineStageId && stage.status === lead.status)
        || (lead.status === "CONVERTED" && stage.status === "WON"),
    }))
    : leadStatusOptions
      .filter(status => status !== "CONVERTED" || lead.status === "CONVERTED")
      .map(status => ({ id: status, name: leadStatusLabels[status], status, selected: status === lead.status }));
  return {
    options,
    usesStageIds: Boolean(lead.pipelineId && stages.length),
    closed: closedLeadStatuses.includes(lead.status),
    archived: Boolean(lead.archivedAt),
  };
}

/** Whether the stage can change at all (closed and archived leads keep theirs). */
export const canChangeLeadStage = (choice: LeadStageChoice) => !choice.closed && !choice.archived;

/** The request that moves a lead to an option: the stage endpoint for linked leads, the status endpoint otherwise. */
export function leadStageRequest(choice: Pick<LeadStageChoice, "usesStageIds">, option: Pick<LeadStageOption, "id" | "status">) {
  return choice.usesStageIds
    ? { path: "stage", method: "POST", body: { pipelineStageId: option.id } } as const
    : { path: "status", method: "PATCH", body: { status: option.status } } as const;
}
