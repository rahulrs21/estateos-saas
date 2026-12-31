"use client";

import { useId, useState, type FormEvent } from "react";
import { fromDubaiDateTimeInput, LeadField, selectClassName, textareaClassName } from "@/modules/leads/components/lead-ui";
import { leadPropertyViewingSchema } from "@/modules/leads/property-validation";
import type { LeadPropertyData } from "@/modules/leads/server/property-service";
import { FormEnd, TimeFields } from "./calendar-form";
import { useCalendarAction } from "./use-calendar-action";

/** Who can take a viewing. Agents are offered only when they hold both the lead and the property; the database applies the same rule. */
export function assigneeChoices(data: LeadPropertyData, propertyAssignee: string | null | undefined, current?: { id: string; name: string } | null) {
  const eligible = data.viewingAssignees.filter(row => row.role !== "AGENT" || (row.id === data.leadAssignedMembershipId && row.id === propertyAssignee));
  return current && !eligible.some(row => row.id === current.id) ? [...eligible, { ...current, role: "CURRENT" }] : eligible;
}

/** The shortlisted properties a viewing can be booked for. */
export const viewableProperties = (data: LeadPropertyData) => data.shortlist.filter(item => (item.status === "SAVED" || item.status === "INTERESTED") && item.property.inventoryStatus === "AVAILABLE" && !item.property.archivedAt);

/** Books a viewing of one property, or of one chosen from the lead's shortlist. Used on the lead and on the calendar. */
export function ScheduleViewingForm({ leadId, data, propertyId, start, preferredAssignee, onSaved }: { leadId: string; data: LeadPropertyData; propertyId?: string; start?: string; preferredAssignee?: string; onSaved: () => void }) {
  const id = useId(), { run, pending, error, setError, clash, reset } = useCalendarAction(data.organizationId);
  const properties = viewableProperties(data), [chosen, setChosen] = useState(propertyId ?? properties[0]?.propertyId ?? "");
  const choices = assigneeChoices(data, data.shortlist.find(item => item.propertyId === chosen)?.property.assignedMembershipId);
  const assignee = [preferredAssignee, data.leadAssignedMembershipId].find(wanted => choices.some(row => row.id === wanted)) ?? choices[0]?.id ?? "";
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const parsed = leadPropertyViewingSchema.safeParse({
      leadId, propertyId: chosen, scheduledAt: fromDubaiDateTimeInput(String(form.get("scheduledAt") ?? "")), durationMinutes: Number(form.get("durationMinutes")),
      assignedMembershipId: form.get("assignedMembershipId"), customerConfirmation: form.get("customerConfirmation"), notes: form.get("notes"), refuseClash: !clash,
    });
    if (!parsed.success) { setError(parsed.error.issues[0]!.message); return; }
    const body: Record<string, unknown> = { ...parsed.data }; delete body.leadId;
    if (await run(`/api/leads/${leadId}/viewings`, body, "Viewing scheduled.")) onSaved();
  }
  return <form onSubmit={submit} onChange={reset} aria-busy={pending} className="space-y-4">
    {!propertyId && <LeadField id={`${id}-property`} label="Property"><select id={`${id}-property`} name="propertyId" className={selectClassName} value={chosen} onChange={event => setChosen(event.target.value)}>{properties.map(item => <option key={item.propertyId} value={item.propertyId}>{[item.property.propertyReference, item.property.project?.projectName || item.property.community].filter(Boolean).join(", ")}</option>)}</select></LeadField>}
    <TimeFields id={id} start={start} />
    <LeadField id={`${id}-assignee`} label="Assigned agent" hint={choices.length ? undefined : "No one can take this viewing yet. Assign the lead and the property to the same agent, or ask an administrator."}><select key={chosen} id={`${id}-assignee`} name="assignedMembershipId" className={selectClassName} defaultValue={assignee} required>{choices.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}</select></LeadField>
    <LeadField id={`${id}-confirmation`} label="Customer confirmation"><select id={`${id}-confirmation`} name="customerConfirmation" className={selectClassName} defaultValue="PENDING"><option value="PENDING">Awaiting confirmation</option><option value="CONFIRMED">Confirmed by customer</option><option value="DECLINED">Declined by customer</option></select></LeadField>
    <LeadField id={`${id}-notes`} label="Viewing notes"><textarea id={`${id}-notes`} name="notes" maxLength={4000} className={textareaClassName} /></LeadField>
    <FormEnd clash={clash} error={error} pending={pending} save="Schedule viewing" anyway="Book anyway" disabled={!choices.length || !chosen} />
  </form>;
}
