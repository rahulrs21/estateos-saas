import { z } from "zod";

import { dealReference } from "../deals/model";
import { canonicalUuid as canonical } from "../organizations/server/identifiers";
import { COMPANY_ROLES } from "./api";

/**
 * The mobile Tasks tab (GET /api/mobile/tasks): the member's pending lead follow-ups and work
 * tasks, and the team queue for owners, admins and managers, built from the web's own read
 * (listMyTasks), which runs as the member so the database decides what each one sees.
 */

const id = z.string().min(1);
const text = z.string().nullable();

export const mobileTaskSchema = z.object({
  kind: z.enum(["FOLLOW_UP", "WORK_TASK"]),
  id,
  title: z.string(),
  dueAt: z.string(),
  /** The lead the task is about (follow-ups always; work tasks sometimes). */
  leadId: text,
  leadName: text,
  /** What a work task is about: a listing ("REF-001 · Marina apartment") or a deal ("Deal D-4F2A91C0"), as text, so installed apps show both. */
  listing: text,
  /** An unassigned work task in the team queue (owners, admins and managers see these). */
  queue: z.boolean(),
  /** Created by a workflow rather than a person. */
  fromWorkflow: z.boolean(),
});
export type MobileTask = z.infer<typeof mobileTaskSchema>;

export const mobileTasksSchema = z.object({
  companyId: id,
  role: z.enum(COMPANY_ROLES),
  /** Soonest first. */
  tasks: z.array(mobileTaskSchema),
  /** The server returns at most 100 of each kind; more may exist. */
  truncated: z.boolean(),
});
export type MobileTasks = z.infer<typeof mobileTasksSchema>;

interface TasksRow {
  followUps: { id: string; title: string; dueAt: string; leadId: string; lead?: { fullName: string } | null }[];
  workTasks: { id: string; title: string; dueAt: string; assignedMembershipId?: string | null; listingId?: string | null; listing?: { title: string; listingReference: string } | null; dealId?: string | null; leadId?: string | null; sourceExecutionId?: string | null }[];
  role: string;
}

/** The page size of the web's read (ListMyTasks, limit 100). */
const PAGE = 100;

export function toMobileTasks(companyId: string, data: TasksRow): MobileTasks {
  const tasks: MobileTask[] = [
    ...data.followUps.map(row => ({
      kind: "FOLLOW_UP" as const, id: canonical(row.id), title: row.title, dueAt: row.dueAt,
      leadId: canonical(row.leadId), leadName: row.lead?.fullName ?? null, listing: null, queue: false, fromWorkflow: false,
    })),
    ...data.workTasks.map(row => ({
      kind: "WORK_TASK" as const, id: canonical(row.id), title: row.title, dueAt: row.dueAt,
      leadId: row.leadId ? canonical(row.leadId) : null, leadName: null,
      listing: row.dealId ? `Deal ${dealReference(canonical(row.dealId))}` : row.listing ? `${row.listing.listingReference} · ${row.listing.title}` : null,
      queue: !row.assignedMembershipId, fromWorkflow: Boolean(row.sourceExecutionId),
    })),
  ].sort((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt) || a.id.localeCompare(b.id));
  return {
    companyId: canonical(companyId),
    role: data.role as MobileTasks["role"],
    tasks,
    truncated: data.followUps.length >= PAGE || data.workTasks.length >= PAGE,
  };
}
