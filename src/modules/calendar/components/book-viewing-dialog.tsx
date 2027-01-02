"use client";

import Link from "next/link";
import { useId, useState, type FormEvent } from "react";
import { Search } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { LeadField, LeadFormMessage, toDubaiDateTimeInput } from "@/modules/leads/components/lead-ui";
import type { LeadPropertyData } from "@/modules/leads/server/property-service";
import { ScheduleViewingForm, viewableProperties } from "./schedule-viewing-form";

type Lead = { id: string; fullName: string };

async function read<T>(path: string, otherwise: string): Promise<T> {
  const response = await fetch(path, { credentials: "same-origin", cache: "no-store" }), result = await response.json().catch(() => ({}));
  if (!response.ok || !result.data) throw new Error(result.error?.message || otherwise);
  return result.data as T;
}

/** Books a viewing from the calendar: the client first, then a property from their shortlist, at the chosen time. */
export function BookViewingDialog({ start, assignee, onClose }: { start?: number; assignee?: string; onClose: () => void }) {
  const id = useId();
  const [leads, setLeads] = useState<Lead[] | null>(null);
  const [chosen, setChosen] = useState<{ lead: Lead; data: LeadPropertyData } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function attempt(work: () => Promise<void>) {
    setBusy(true); setError("");
    try { await work(); } catch (caught) { setError(caught instanceof Error ? caught.message : "Something went wrong. Please try again."); } finally { setBusy(false); }
  }
  function find(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const search = String(new FormData(event.currentTarget).get("search") ?? "").trim();
    void attempt(async () => setLeads((await read<{ leads: Lead[] }>(`/api/leads?search=${encodeURIComponent(search)}&limit=8`, "Leads could not be searched.")).leads));
  }
  const choose = (lead: Lead) => attempt(async () => setChosen({ lead, data: await read<LeadPropertyData>(`/api/leads/${lead.id}/properties`, "This lead's properties could not be loaded.") }));
  return <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
    <DialogContent className="max-h-[90dvh] max-w-[calc(100%-1rem)] gap-4 overflow-y-auto p-5 sm:max-w-lg sm:p-6">
      <DialogHeader className="pr-6"><DialogTitle className="text-lg">Book a viewing</DialogTitle><DialogDescription>{chosen ? `For ${chosen.lead.fullName}. Times are in Dubai.` : "Choose the client first."}</DialogDescription></DialogHeader>
      {!chosen ? <>
        <form onSubmit={find}><LeadField id={`${id}-search`} label="Client"><div className="flex gap-2"><Input id={`${id}-search`} name="search" type="search" required maxLength={100} autoFocus placeholder="Name, phone or email" /><Button type="submit" variant="outline" className="h-10" disabled={busy}><Search aria-hidden="true" />Search</Button></div></LeadField></form>
        {leads && (leads.length ? <ul className="divide-y rounded-lg border">{leads.map(lead => <li key={lead.id}><button type="button" disabled={busy} onClick={() => choose(lead)} className="w-full px-3 py-2.5 text-left text-sm font-medium outline-none hover:bg-muted/50 focus-visible:bg-muted disabled:opacity-60">{lead.fullName}</button></li>)}</ul> : <p className="text-sm text-muted-foreground">No open lead matches. Try another name, or add the lead first.</p>)}
      </> : viewableProperties(chosen.data).length ? <ScheduleViewingForm leadId={chosen.lead.id} data={chosen.data} start={start ? toDubaiDateTimeInput(new Date(start).toISOString()) : undefined} preferredAssignee={assignee} onSaved={onClose} />
        : <div className="space-y-3 rounded-lg border bg-muted/20 p-4 text-sm"><p>{chosen.lead.fullName} has no available property on their shortlist. Add one to the lead, then book the viewing.</p><Link href={`/leads/${chosen.lead.id}#lead-shortlist`} className={buttonVariants({ variant: "outline", size: "sm" })}>Open the lead</Link></div>}
      {chosen && <Button type="button" variant="link" className="h-auto justify-self-start p-0" onClick={() => setChosen(null)}>Choose another client</Button>}
      <LeadFormMessage message={error} />
    </DialogContent>
  </Dialog>;
}
