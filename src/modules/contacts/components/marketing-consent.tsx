"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import type { MarketingView } from "@/modules/integrations/server/marketing";
import { leadRequest } from "@/modules/leads/client";
import { LeadFormMessage, textareaClassName } from "@/modules/leads/components/lead-ui";
import { formatLeadDate } from "@/modules/leads/format-date";

const MAILCHIMP_STATES: Record<string, string> = {
  SENDING: "Being added", SUBSCRIBED: "Subscribed", PENDING: "Waiting for the person to confirm", TRANSACTIONAL: "Not subscribed to marketing",
  UNSUBSCRIBED: "Unsubscribed. Only the person can subscribe again, through a Mailchimp signup form", CLEANED: "Emails to this address bounce", ARCHIVED: "Archived in Mailchimp",
  REMOVED: "Removed, or changed address, in Mailchimp. EstateOS does not add them again",
};

function status(marketing: MarketingView) {
  const { consent, email, consentEmail, at, by, source, formTick } = marketing;
  const when = at ? formatLeadDate(at, true) : "";
  if (consent === "GIVEN" && consentEmail !== email) return { title: "New consent needed", line: `The consent from ${when} was for ${consentEmail}, not for the current address.` };
  if (consent === "GIVEN" && source === "FORM") return { title: "Agreed", line: `Ticked the marketing box on ${formTick && formTick.at === at ? `the website form “${formTick.form}”` : "a website form"}, ${when}.` };
  if (consent === "GIVEN") return { title: "Agreed", line: `Recorded ${when}${by ? ` by ${by}` : ""}.` };
  if (consent === "WITHDRAWN") return { title: "Do not send marketing", line: source === "MAILCHIMP" ? `Unsubscribed in Mailchimp, ${when}.` : `Recorded ${when}${by ? ` by ${by}` : ""}.` };
  return { title: "Not recorded", line: "Having an email address is not permission to send marketing." };
}

/** Whether the person agreed to marketing email. Only contacts who agreed are sent to Mailchimp. */
export function MarketingConsentCard({ contactId, organizationId, canManage, marketing }: { contactId: string; organizationId: string; canManage: boolean; marketing: MarketingView | null }) {
  const [dialog, setDialog] = useState<"GIVEN" | "WITHDRAWN" | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const router = useRouter();
  const open = (value: "GIVEN" | "WITHDRAWN") => { setNote(""); setError(""); setDialog(value); };
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!marketing?.email) return;
    setBusy(true); setError("");
    try {
      await leadRequest(`/api/contacts/${encodeURIComponent(contactId)}/marketing-consent`, "POST", { given: dialog === "GIVEN", email: marketing.email, note: note.trim() || null }, organizationId);
      toast.success(dialog === "GIVEN" ? "Consent recorded." : "No more marketing will be sent.");
      setDialog(null);
      router.refresh();
    } catch (caught) { setError(caught instanceof Error ? caught.message : "This could not be saved. Please try again."); }
    finally { setBusy(false); }
  }
  const view = marketing && status(marketing);
  const covered = marketing?.consent === "GIVEN" && marketing.consentEmail === marketing.email;
  // A form is anonymous, so a tick never undoes an earlier "stop" or covers another address. The team is told, and can ask the person.
  const refusedTick = marketing?.formTick && !covered && (marketing.consent !== "WITHDRAWN" || !marketing.at || marketing.formTick.at > marketing.at) ? marketing.formTick : null;
  return <Card className="shadow-xs" data-testid="marketing-consent">
    <CardHeader><CardTitle className="text-base">Email marketing</CardTitle><CardDescription>Whether this person agreed to receive marketing emails.</CardDescription></CardHeader>
    <CardContent className="space-y-4">
      {!marketing || !view ? <p className="text-sm text-muted-foreground">This part could not be loaded. Reload the page to try again.</p> : <>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <p className="text-sm font-medium" data-testid="marketing-consent-status">{view.title}</p>
            <p className="text-sm break-words text-muted-foreground">{view.line}</p>
            {marketing.note && <p className="text-sm break-words text-muted-foreground">“{marketing.note}”</p>}
          </div>
          {canManage && marketing.email && <div className="flex flex-wrap gap-2">
            {!covered && <Button size="sm" variant="outline" onClick={() => open("GIVEN")} data-testid="marketing-consent-give">Record consent</Button>}
            {marketing.consent !== "WITHDRAWN" && <Button size="sm" variant="ghost" onClick={() => open("WITHDRAWN")} data-testid="marketing-consent-withdraw">{covered ? "Withdraw" : "Do not send"}</Button>}
          </div>}
        </div>
        {refusedTick && <p className="border-t pt-3 text-sm text-muted-foreground" data-testid="marketing-form-tick">
          The marketing box was ticked for this address on the website form “{refusedTick.form}”, {formatLeadDate(refusedTick.at, true)}. This did not change the consent, because marketing to this address was stopped before, or the contact had another address then. If the person confirms it, record their consent.
        </p>}
        {!marketing.email && <p className="text-sm text-muted-foreground">Add an email address to the contact first.</p>}
        {marketing.mailchimp && (covered || marketing.mailchimp.state) && <p className="border-t pt-3 text-sm text-muted-foreground" data-testid="marketing-mailchimp">
          Mailchimp, {marketing.mailchimp.audience}: {marketing.mailchimp.problem ? `not accepted. ${marketing.mailchimp.problem}` : marketing.mailchimp.state ? MAILCHIMP_STATES[marketing.mailchimp.state] ?? marketing.mailchimp.state : "waiting to be sent"}
        </p>}
      </>}
    </CardContent>
    <Dialog open={dialog !== null} onOpenChange={next => { if (!next && !busy) setDialog(null); }}><DialogContent className="sm:max-w-lg">
      <form onSubmit={submit} className="space-y-4">
        <DialogHeader><DialogTitle>{dialog === "GIVEN" ? "Record marketing consent" : "Stop marketing emails"}</DialogTitle>
          <DialogDescription>{dialog === "GIVEN" ? `Only if the person agreed to marketing emails at ${marketing?.email}. An enquiry about a property is not enough.`
            : `This covers every contact with ${marketing?.email}. If EstateOS added the address to Mailchimp, it is unsubscribed there, and only the person can subscribe again.`}</DialogDescription></DialogHeader>
        <div className="space-y-1.5"><Label htmlFor="marketing-note">{dialog === "GIVEN" ? "How did they agree?" : "Reason (optional)"}</Label>
          <textarea id="marketing-note" className={textareaClassName} value={note} onChange={event => setNote(event.target.value)} maxLength={300} required={dialog === "GIVEN"} minLength={dialog === "GIVEN" ? 3 : undefined} placeholder={dialog === "GIVEN" ? "Ticked the newsletter box at the Marina open house" : ""} /></div>
        <LeadFormMessage message={error} />
        <DialogFooter><Button type="button" variant="outline" onClick={() => setDialog(null)} disabled={busy}>Cancel</Button>
          <Button type="submit" disabled={busy} data-testid="marketing-consent-submit">{busy && <LoaderCircle className="animate-spin" aria-hidden="true" />}{dialog === "GIVEN" ? "Record consent" : "Stop marketing"}</Button></DialogFooter>
      </form>
    </DialogContent></Dialog>
  </Card>;
}
