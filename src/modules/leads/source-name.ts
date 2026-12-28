import { canonicalUuid } from "../organizations/server/identifiers";

/*
 * The source shown on a lead. Leads from connected apps share one list entry ("Connected apps (API)"), so for them
 * the lead's own text, sent by the app (the name of a form, for example), says more than the entry's name.
 */

type SourcedLead = { sourceId?: string | null; source?: string | null };

export function leadSourceName(lead: SourcedLead, sources: ReadonlyArray<{ id: string; name: string; sourceType: string }>): string | null {
  const listed = sources.find(source => source.id === lead.sourceId);
  return (listed?.sourceType === "API" ? lead.source || listed.name : listed?.name || lead.source) || null;
}

/** Editors send the list entry's name with every save. This keeps what the app sent until someone picks another source. */
export function sourceAfterEdit(edited: SourcedLead, current: SourcedLead & { leadSource?: { sourceType: string } | null } | null | undefined): string | null {
  const unchanged = current?.leadSource?.sourceType === "API" && edited.sourceId && current.sourceId && canonicalUuid(edited.sourceId) === canonicalUuid(current.sourceId);
  return (unchanged ? current.source : null) || edited.source || null;
}
