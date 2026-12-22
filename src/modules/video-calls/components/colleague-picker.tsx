"use client";

import { useEffect, useState } from "react";
import { Check, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { LeadAvatar } from "@/modules/leads/components/lead-ui";
import { communicationsGet, errorMessage } from "@/modules/communications/client";

interface Colleague { id: string; name: string; role: string }
const ROLES: Record<string, string> = {OWNER: "Owner", ADMIN: "Administrator", MANAGER: "Manager", AGENT: "Agent", VIEWER: "Viewer"};

/** Active colleagues to invite; people already in the call are left out. */
export function ColleaguePicker({selected, onChange, exclude = [], max, className}: {selected: string[]; onChange: (ids: string[]) => void; exclude?: string[]; max: number; className?: string}) {
  const [people, setPeople] = useState<Colleague[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  useEffect(() => {
    let active = true;
    communicationsGet<Colleague[]>("/api/communications/meetings/attendees", "Your colleagues could not be loaded.")
      .then(list => { if (active) setPeople(list); }, problem => { if (active) setError(errorMessage(problem, "Your colleagues could not be loaded.")); });
    return () => { active = false; };
  }, []);
  if (error) return <p role="alert" className="text-sm text-destructive">{error}</p>;
  if (!people) return <p role="status" className="text-sm text-muted-foreground">Loading colleagues…</p>;
  const available = people.filter(person => !exclude.includes(person.id));
  if (!available.length) return <p className="rounded-lg border border-dashed px-3 py-4 text-center text-sm text-muted-foreground">There is no one else to invite.</p>;
  const shown = available.filter(person => person.name.toLowerCase().includes(query.trim().toLowerCase()));
  return <div className={cn("overflow-hidden rounded-lg border", className)}>
    {available.length > 5 && <div className="relative border-b"><Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
      <Input value={query} onChange={event => setQuery(event.target.value)} aria-label="Search colleagues" placeholder="Search colleagues" className="h-9 rounded-none border-0 pl-9 shadow-none focus-visible:ring-0" /></div>}
    <ul className="max-h-44 overflow-y-auto p-1" aria-label="Colleagues">
      {shown.map(person => {
        const on = selected.includes(person.id);
        return <li key={person.id}><button type="button" role="checkbox" aria-checked={on} disabled={!on && selected.length >= max}
          onClick={() => onChange(on ? selected.filter(id => id !== person.id) : [...selected, person.id])}
          className="flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left text-sm outline-none hover:bg-muted/60 focus-visible:bg-muted disabled:opacity-50">
          <LeadAvatar name={person.name} className="size-7 text-[10px]" />
          <span className="min-w-0 flex-1 truncate">{person.name}<span className="ml-2 text-xs text-muted-foreground">{ROLES[person.role] ?? ""}</span></span>
          <span className={cn("grid size-4.5 shrink-0 place-items-center rounded border", on ? "border-primary bg-primary text-primary-foreground" : "border-input")} aria-hidden="true">{on && <Check className="size-3" />}</span>
        </button></li>;
      })}
      {!shown.length && <li className="px-2 py-3 text-center text-sm text-muted-foreground">No one by that name.</li>}
    </ul>
  </div>;
}
