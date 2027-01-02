import { LeadField, selectClassName } from "@/modules/leads/components/lead-ui";
import type { assigneeField } from "../assignees";

/** Who takes the viewing. The lead's agent stays in the list, with the reason, when they can't. Give it the property as its key, so another property starts again. */
export function AssigneeSelect({ id, label, hint, field }: { id: string; label: string; hint?: string; field: ReturnType<typeof assigneeField> }) {
  const { choices, unavailable, initial } = field;
  return <LeadField id={id} label={label} hint={choices.length ? hint : "No one can take this viewing yet. Assign the lead and the property to the same agent, or ask an administrator."}><select id={id} name="assignedMembershipId" className={selectClassName} defaultValue={initial} required>
    {!initial && <option value="" disabled>Choose who takes the viewing</option>}
    {unavailable && <option value={unavailable.id} disabled>{unavailable.name} (no access to this property)</option>}
    {choices.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
  </select></LeadField>;
}
