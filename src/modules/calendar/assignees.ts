/** The part of a lead's property data this needs. */
type Data = { viewingAssignees: Array<{ id: string; role: string; name: string }>; leadAssignedMembershipId: string | null };

/** Who can take a viewing. Agents are offered only when they hold both the lead and the property; the database applies the same rule. */
export function assigneeChoices(data: Data, propertyAssignee: string | null | undefined, current?: { id: string; name: string } | null) {
  const eligible = data.viewingAssignees.filter(row => row.role !== "AGENT" || (row.id === data.leadAssignedMembershipId && row.id === propertyAssignee));
  return current && !eligible.some(row => row.id === current.id) ? [...eligible, { ...current, role: "CURRENT" }] : eligible;
}

/**
 * The choices for one property, with the lead's agent named when they can't take it, and who is chosen at first.
 * Nobody is then: the viewing must not go to someone else without the person noticing.
 */
export function assigneeField(data: Data, propertyAssignee: string | null | undefined, preferred?: string | null) {
  const choices = assigneeChoices(data, propertyAssignee), holds = (id: string | null | undefined) => choices.some(row => row.id === id), leadAgent = data.leadAssignedMembershipId;
  if (leadAgent && !holds(leadAgent)) return { choices, unavailable: data.viewingAssignees.find(row => row.id === leadAgent) ?? null, initial: "" };
  return { choices, unavailable: null, initial: [preferred, leadAgent].find(holds) ?? choices[0]?.id ?? "" };
}
