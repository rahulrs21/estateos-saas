"use client";

import { useId, useState, type FormEvent } from "react";
import { LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { LeadFormMessage } from "@/modules/leads/components/lead-ui";
import { percentInput } from "../commission";
import type { CommissionSetup } from "../types";
import { useDealAction } from "./use-deal-action";

const ROLE_LABELS: Record<string, string> = { OWNER: "Owner", ADMIN: "Administrator", MANAGER: "Manager", AGENT: "Agent" };

function UsualShare({ member, organizationId }: { member: CommissionSetup["members"][number]; organizationId: string }) {
  const id = useId(), { run, pending, error } = useDealAction(organizationId), saved = member.usualBps === null ? "" : percentInput(member.usualBps), [value, setValue] = useState(saved);
  async function submit(event: FormEvent) { event.preventDefault(); await run("/api/commission/agents", { membershipId: member.id, percent: value.trim() }, `${member.name}'s usual share saved.`); }
  return <li className="py-3 first:pt-0 last:pb-0"><form onSubmit={submit} aria-busy={pending} className="flex flex-wrap items-center gap-3">
    <label htmlFor={id} className="min-w-40 flex-1"><span className="block text-sm font-medium break-words">{member.name}</span><span className="block text-xs break-words text-muted-foreground">{ROLE_LABELS[member.role] ?? member.role}{member.email !== member.name && ` · ${member.email}`}</span></label>
    <div className="relative w-28"><Input id={id} inputMode="decimal" className="h-9 pr-7" placeholder="Not set" value={value} onChange={event => setValue(event.target.value)} aria-invalid={Boolean(error)} /><span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted-foreground" aria-hidden="true">%</span></div>
    <Button type="submit" size="sm" variant="outline" disabled={pending || value.trim() === saved} aria-label={`Save ${member.name}'s usual share`}>{pending && <LoaderCircle className="animate-spin" aria-hidden="true" />}Save</Button></form>
    {error && <div className="mt-2"><LeadFormMessage message={error} /></div>}</li>;
}

export function CommissionSettings({ data }: { data: CommissionSetup }) {
  const vat = useDealAction(data.organizationId), id = useId();
  return <div className="space-y-5">
    <Card className="shadow-xs ring-border"><CardHeader><CardTitle role="heading" aria-level={2}>VAT</CardTitle><CardDescription>New fees get 5% VAT on top. Fees already recorded do not change.</CardDescription></CardHeader>
      <CardContent className="space-y-3"><div className="flex items-center justify-between gap-4"><span id={id} className="text-sm font-medium">This company is registered for VAT</span><Switch aria-labelledby={id} checked={data.vatRegistered} disabled={vat.pending} onCheckedChange={vatRegistered => void vat.run("/api/commission/settings", { vatRegistered }, vatRegistered ? "New fees include VAT." : "New fees have no VAT.")} /></div><LeadFormMessage message={vat.error} /></CardContent></Card>
    <Card className="shadow-xs ring-border"><CardHeader><CardTitle role="heading" aria-level={2}>Usual shares</CardTitle><CardDescription>Each person&apos;s part of a fee, after any partner broker. It is filled in on new fees, and you can change it on each one. Only owners and administrators see this.</CardDescription></CardHeader>
      <CardContent><ul className="divide-y">{data.members.map(member => <UsualShare key={`${member.id}-${member.usualBps}`} member={member} organizationId={data.organizationId} />)}</ul></CardContent></Card>
  </div>;
}
