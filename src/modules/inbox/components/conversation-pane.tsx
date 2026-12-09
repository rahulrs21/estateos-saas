"use client";

import Link from "next/link";
import { Fragment, useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { ArrowLeft, Check, CheckCheck, CircleAlert, Clock3, ContactRound, Link2, Loader2, MapPin, Maximize2, Megaphone, Minimize2, PanelRight, Paperclip, Plus, ShieldCheck, Sparkles, StickyNote, UserPlus, UserRound, X } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { communicationsGet, communicationsSend, errorMessage } from "@/modules/communications/client";
import { CALL_OUTCOME_LABELS, CALL_STATUS_LABELS, type CallOutcome, type CallStatus } from "@/modules/communications/model";
import { formatLeadDate, textareaClassName } from "@/modules/leads/components/lead-ui";
import { CHANNEL_LABELS, DELIVERY_LABELS, PRIORITIES, PRIORITY_LABELS, STATUS_LABELS, type ConversationStatus, type DeliveryStatus, type InboxChannel, type Priority } from "../model";
import type { ConversationView, CustomerContextView, MessageListView } from "../server/conversations";
import { AssistantPanel, Composer, ReplyTray, useReplies } from "./reply-panel";
import { EmailMessage } from "./email-message";
import { CHANNEL_TEXT_TONES, ContactAvatar, clockTime, dayLabel, inPlace, messageDay, openConversation, usePreference } from "./inbox-ui";
import { MEDIA_ERROR_LABELS } from "../whatsapp-media";
import { INLINE_TYPES } from "../attachments";
import { mapsUrl, readDetails, type MessageDetails } from "../message-details";
import { whatsappFailureReason } from "../whatsapp-errors";

const isType = (group: readonly string[], mimeType: string) => group.includes(mimeType);
type Attachment = Message["attachments"][number];
/** Why a file is not stored (yet): still downloading, the recorded reason, or not fetched at all. */
function attachmentState(item: Attachment) {
  if (item.scanStatus === "BLOCKED") return "blocked by the file check";
  if (item.available) return item.scanStatus === "NOT_SCANNED" ? "not virus-scanned" : null;
  const reason = item.mediaError ? MEDIA_ERROR_LABELS[item.mediaError] ?? null : null;
  if (item.downloading) return item.mediaError ? `not downloaded yet${reason ? ` (${reason})` : ", trying again"}` : "downloading…";
  return `not downloaded${reason ? ` (${reason})` : " (needs a connected provider)"}`;
}

type Message = MessageListView["messages"][number];
type Assignee = {id: string; name: string; role: string};

// Phones: full-width cells at 16px (smaller text makes iPhone zoom in on tap); wider screens: compact inline selects.
const TOOLBAR_SELECT = "h-8 w-full min-w-0 rounded-md border border-input bg-background px-1.5 text-base shadow-xs outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40 disabled:opacity-60 sm:h-7 sm:w-auto sm:max-w-44 sm:px-2 sm:text-xs";

const TOOLBAR_LABEL = "flex min-w-0 flex-col gap-0.5 font-medium text-muted-foreground sm:flex-row sm:items-center sm:gap-1.5";

function DeliveryMark({status, inverted}: {status: string; inverted: boolean}) {
  const label = DELIVERY_LABELS[status as DeliveryStatus] ?? status;
  const tone = inverted ? "text-primary-foreground/75" : "text-muted-foreground";
  const mark = status === "READ" ? <CheckCheck aria-hidden className={cn("size-3.5", inverted ? "text-sky-200" : "text-sky-500")} />
    : status === "DELIVERED" ? <CheckCheck aria-hidden className={cn("size-3.5", tone)} />
    : status === "SENT" ? <Check aria-hidden className={cn("size-3.5", tone)} />
    : status === "FAILED" ? <CircleAlert aria-hidden className="size-3.5 text-red-300" />
    : status === "QUEUED" || status === "DRAFT" ? <Clock3 aria-hidden className={cn("size-3", tone)} /> : null;
  return <span className="inline-flex items-center gap-0.5" title={label}>{mark}<span className={mark ? "sr-only" : undefined}>{label}</span></span>;
}

/** Phase 7G.1: a shared location or contacts, as a card (text only; the map link carries the coordinates only). */
function DetailsCard({details, inbound}: {details: MessageDetails; inbound: boolean}) {
  const box = cn("space-y-1 rounded-lg px-2.5 py-2 text-xs", inbound ? "bg-muted" : "bg-black/10");
  if (details.kind === "location") return <div className={box} data-testid="message-location">
    <p className="flex items-center gap-1.5 font-medium"><MapPin aria-hidden className="size-3.5 shrink-0" />{details.name ?? "Shared location"}</p>
    {details.address && <p dir="auto" className="opacity-80">{details.address}</p>}
    <p className="tabular-nums opacity-70">{details.latitude}, {details.longitude}</p>
    <a href={mapsUrl(details.latitude, details.longitude)} target="_blank" rel="noopener noreferrer" className="inline-block font-medium underline underline-offset-2">Open in Maps</a>
  </div>;
  return <ul className="space-y-1.5" data-testid="message-contacts">{details.contacts.map((contact, index) => <li key={index} className={box}>
    <p className="flex items-center gap-1.5 font-medium"><ContactRound aria-hidden className="size-3.5 shrink-0" /><span dir="auto">{contact.name}</span></p>
    {contact.phones.map(entry => <p key={entry.phone} className="tabular-nums opacity-80">{entry.phone}</p>)}
    {contact.emails.map(address => <p key={address} className="opacity-80">{address}</p>)}
    {contact.phones[0] && <Link href={`/leads/new?name=${encodeURIComponent(contact.name)}&phone=${encodeURIComponent(contact.phones[0].phone)}`} className="inline-block font-medium underline underline-offset-2">Create lead</Link>}
  </li>)}</ul>;
}

/**
 * A chat message (WhatsApp, website, simulator) as a bubble, laid out like WhatsApp Web: a tail only on the first of a
 * run from the same side, the time tucked into the last line of text, and photos and videos large enough to read.
 * Text only: messages are never rendered as HTML, so markup or scripts in them are inert.
 */
function MessageBubble({message, conversationId, continued}: {message: Message; conversationId: string; /** The previous message came from the same side. */ continued: boolean}) {
  const inbound = message.direction === "INBOUND";
  const details = message.contentRedactedAt ? null : readDetails(message.detailsJson);
  const failed = !inbound && message.deliveryStatus === "FAILED";
  const visual = message.attachments.some(item => item.available && (isType(INLINE_TYPES.image, item.mimeType) || isType(INLINE_TYPES.video, item.mimeType)));
  const plain = !details && !message.attachments.length && !failed && !message.simulated;
  // A shared location or contact is shown as its card; its text form (kept for search and previews) is not repeated.
  const text = message.contentRedactedAt || details ? null : message.content ?? (message.attachments.length ? null : `[${message.messageType.toLowerCase()} message]`);
  const meta = <span className={cn("inline-flex items-center gap-1 text-[10px] leading-none tabular-nums", inbound ? "text-muted-foreground" : "text-primary-foreground/75")}>
    {message.simulated && <Badge variant="destructive" className="h-4 px-1 text-[9px]">SIMULATED</Badge>}
    {message.deliveryStatus === "UNKNOWN" && message.providerStatusRaw && <span>({message.providerStatusRaw})</span>}
    <time dateTime={message.providerTimestamp ?? message.createdAt} title={formatLeadDate(message.providerTimestamp ?? message.createdAt, true)}>{clockTime(message.providerTimestamp ?? message.createdAt)}</time>
    {!inbound && <DeliveryMark status={message.deliveryStatus} inverted />}
  </span>;
  return <li className={cn("flex", inbound ? "justify-start" : "justify-end", continued ? "mt-0.5" : "mt-2.5 first:mt-0")} data-direction={message.direction}>
    <div className={cn("relative max-w-[min(78%,40rem)] text-sm shadow-xs", visual ? "p-1" : "px-2.5 py-1.5",
      inbound ? "rounded-xl border bg-card text-card-foreground" : "rounded-xl bg-primary text-primary-foreground",
      !continued && (inbound ? "rounded-tl-sm" : "rounded-tr-sm"))}>
      {!inbound && !continued && message.author?.displayName && <p className={cn("text-[11px] font-medium opacity-80", visual && "px-1.5 pt-0.5")}>{message.author.displayName}</p>}
      {message.attachments.length > 0 && <ul className={cn("space-y-1 text-xs", inbound ? "text-foreground" : "opacity-95")} aria-label="Attachments">{message.attachments.map(item => {
        const href = `/api/inbox/conversations/${conversationId}/attachments/${item.id}`;
        const state = attachmentState(item);
        const preview = item.available && isType(INLINE_TYPES.image, item.mimeType);
        // Phase 7G.1: voice notes, audio and video play in the chat, through the same authorized, audited route.
        const player = item.available ? isType(INLINE_TYPES.audio, item.mimeType) ? "audio" : isType(INLINE_TYPES.video, item.mimeType) ? "video" : null : null;
        const size = item.sizeBytes > 0 ? <span className="opacity-75">({item.sizeBytes >= 1_048_576 ? `${(item.sizeBytes / 1_048_576).toFixed(1)} MB` : `${Math.max(1, Math.ceil(item.sizeBytes / 1024))} KB`})</span> : null;
        if (player) return <li key={item.id} className={cn("space-y-1", player === "audio" && cn("rounded-lg px-2 py-1.5", inbound ? "bg-muted" : "bg-black/10"))} data-testid="inbox-attachment">
          {player === "audio" ? <audio controls preload="none" src={`${href}?inline=1`} className="h-9 w-72 max-w-full" data-testid="attachment-audio" aria-label={item.fileName} />
            : <video controls preload="metadata" src={`${href}?inline=1`} className="max-h-[22rem] w-[min(100%,22rem)] rounded-lg bg-black" data-testid="attachment-video" aria-label={item.fileName} />}
          <a className={cn("flex items-center gap-1 opacity-80 underline-offset-2 hover:underline", player === "video" && "px-1.5")} href={href} download><Paperclip aria-hidden className="size-3" />
            <span className="min-w-0 truncate">{item.fileName}</span>{size}</a>
        </li>;
        return <li key={item.id} className={cn("rounded-lg", preview ? "overflow-hidden" : cn("flex flex-wrap items-center gap-1 px-2 py-1.5", inbound ? "bg-muted" : "bg-black/10"))} data-testid="inbox-attachment">
          {/* A checked photo is previewed through the same authorized, audited route; other files only download. */}
          {preview ? <a href={`${href}?inline=1`} target="_blank" rel="noopener noreferrer" className="block" aria-label={`Open ${item.fileName}`}>
            {/* eslint-disable-next-line @next/next/no-img-element -- a private, authorized file: never through the public image optimizer */}
            <img src={`${href}?inline=1`} alt={item.fileName} loading="lazy" className="max-h-[22rem] w-auto max-w-[min(100%,22rem)] min-w-32 rounded-lg object-cover" data-testid="attachment-preview" />
          </a> : <>
            <Paperclip aria-hidden className="size-3" />
            {item.available ? <a className="font-medium underline underline-offset-2" href={href} download>{item.fileName}</a> : <span className="font-medium">{item.fileName}</span>}
            {size}
            {state && <span className="opacity-75">· {state}</span>}
          </>}
        </li>;
      })}</ul>}
      {message.contentRedactedAt ? <p className="italic opacity-80">Removed under the company&apos;s retention period.</p>
        : details ? <DetailsCard details={details} inbound={inbound} /> : null}
      {text && <p dir="auto" className={cn("whitespace-pre-wrap wrap-break-word leading-5", visual && "px-1.5 pt-1")}>{text}
        {/* Room for the time on the last line, like a chat app. */}
        {plain && <span aria-hidden className={cn("inline-block", inbound ? "w-10" : "w-14")} />}</p>}
      {plain && text ? <span className="absolute bottom-1 right-2">{meta}</span>
        : <div className={cn("flex justify-end pt-0.5", visual && "px-1.5 pb-0.5")}>{meta}</div>}
      {/* Phase 7B.2: why WhatsApp did not deliver it, in Meta's words made plain. */}
      {failed && <p className="mt-1 flex items-start gap-1.5 rounded-md bg-black/20 px-2 py-1.5 text-[11px] leading-4 text-primary-foreground" data-testid="delivery-failure">
        <CircleAlert aria-hidden className="mt-px size-3.5 shrink-0 text-red-200" />
        <span>Not delivered. {whatsappFailureReason(message.providerStatusRaw) ?? "WhatsApp did not say why. Messages sent from now on show Meta's reason here."}</span></p>}
    </div>
  </li>;
}

function DaySeparator({value}: {value: string}) {
  return <li aria-hidden className="my-2 flex justify-center"><span className="rounded-md bg-card/90 px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground shadow-xs">{dayLabel(value)}</span></li>;
}

function LinkDialog({conversation, organizationId, onDone}: {conversation: ConversationView; organizationId: string; onDone: () => void}) {
  const prefix = useId();
  const [open, setOpen] = useState(false);
  const [term, setTerm] = useState("");
  const [results, setResults] = useState<{leads: Array<{id: string; fullName: string; email?: string | null; phone?: string | null}>; contacts: Array<{id: string; fullName: string; email?: string | null; phone?: string | null}>} | null>(null);
  const [busy, setBusy] = useState(false);
  async function find(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const search = encodeURIComponent(term.trim());
    try {
      const [leads, contacts] = await Promise.all([
        communicationsGet<{leads: Array<{id: string; fullName: string; email?: string | null; phone?: string | null}>}>(`/api/leads?search=${search}&limit=10`, "Leads could not be searched."),
        communicationsGet<{contacts: Array<{id: string; fullName: string; email?: string | null; phone?: string | null}>}>(`/api/contacts?search=${search}&limit=10`, "Contacts could not be searched."),
      ]);
      setResults({leads: leads.leads, contacts: contacts.contacts});
    } catch (problem) { toast.error(errorMessage(problem, "The search failed.")); }
  }
  async function link(body: {leadId?: string; contactId?: string}) {
    setBusy(true);
    try {
      const result = await communicationsSend<{identityMatches: boolean}>(`/api/inbox/conversations/${conversation.id}/link`, organizationId, "POST", {expectedRevision: conversation.revision, ...body});
      toast.success(body.leadId || body.contactId ? (result.identityMatches ? "Linked; the sender's number or email matches this customer." : "Linked. The sender's number or email is not on this customer's record; check it is the same person.") : "Unlinked.");
      setOpen(false); onDone();
    } catch (problem) { toast.error(errorMessage(problem, "The conversation could not be linked.")); }
    finally { setBusy(false); }
  }
  const row = (kind: "leadId" | "contactId", item: {id: string; fullName: string; email?: string | null; phone?: string | null}) => <li key={`${kind}${item.id}`} className="flex items-center justify-between gap-2 py-1.5 text-sm">
    <span className="min-w-0"><span className="font-medium">{item.fullName}</span><span className="block truncate text-xs text-muted-foreground">{[item.phone, item.email].filter(Boolean).join(" · ") || "No phone or email"}</span></span>
    <Button size="sm" variant="outline" disabled={busy} onClick={() => void link({[kind]: item.id})}>Link</Button></li>;
  return <Dialog open={open} onOpenChange={value => { if (!busy) setOpen(value); }}>
    <DialogTrigger render={<Button size="sm" variant={conversation.contactId ? "ghost" : "outline"} />}><Link2 aria-hidden /><span className="hidden sm:inline">{conversation.contactId ? "Change link" : "Link to customer"}</span></DialogTrigger>
    <DialogContent className="max-h-[85vh] overflow-y-auto"><DialogHeader><DialogTitle>Link this conversation</DialogTitle>
      <DialogDescription>Choose the lead or contact this sender is. EstateOS never links by name alone; check the number or email ({conversation.customerIdentity}).</DialogDescription></DialogHeader>
      <form onSubmit={find} className="flex gap-2"><label htmlFor={`${prefix}-q`} className="sr-only">Search leads and contacts</label>
        <Input id={`${prefix}-q`} value={term} onChange={event => setTerm(event.target.value)} placeholder="Name, phone or email" maxLength={120} /><Button type="submit" variant="outline">Search</Button></form>
      {results && <div className="space-y-3">
        <div><h3 className="text-xs font-medium uppercase text-muted-foreground">Leads</h3>{results.leads.length ? <ul className="divide-y">{results.leads.map(item => row("leadId", item))}</ul> : <p className="text-sm text-muted-foreground">No leads you can access.</p>}</div>
        <div><h3 className="text-xs font-medium uppercase text-muted-foreground">Contacts</h3>{results.contacts.length ? <ul className="divide-y">{results.contacts.map(item => row("contactId", item))}</ul> : <p className="text-sm text-muted-foreground">No contacts you can access.</p>}</div>
      </div>}
      {!conversation.leadId && <CreateLeadLink conversation={conversation} />}
      {conversation.contactId && <Button variant="ghost" size="sm" disabled={busy} onClick={() => void link({})}>Unlink</Button>}
    </DialogContent>
  </Dialog>;
}

/** Phase 7E.2: a new lead from this conversation, prefilled from it; the conversation is linked to it (and gives it its source). */
function CreateLeadLink({conversation}: {conversation: ConversationView}) {
  if (conversation.channel !== "WHATSAPP" && conversation.channel !== "EMAIL") return null;
  return <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dashed p-3 text-xs text-muted-foreground">
    <span>Not on the list? Create a lead for this customer.</span>
    <Link href={`/leads/new?conversation=${conversation.id}`} className={buttonVariants({size: "sm", variant: "outline"})}><Plus aria-hidden />Create lead</Link></div>;
}

/** Phase 7E.2: the click-to-WhatsApp ad the customer came from (text from Meta, shown as text). */
function AdStrip({conversation}: {conversation: ConversationView}) {
  if (!conversation.adReferredAt) return null;
  const link = conversation.adSourceHost ? `${conversation.adSourceHost}${conversation.adSourcePath && conversation.adSourcePath !== "/" ? conversation.adSourcePath : ""}` : null;
  return <div className="flex items-start gap-2 border-t bg-sky-500/5 px-3 py-1.5 text-xs sm:px-4" aria-label="The ad the customer came from">
    <Megaphone aria-hidden className="mt-0.5 size-3.5 shrink-0 text-sky-700 dark:text-sky-300" />
    <p className="min-w-0 flex-1"><span className="font-medium text-foreground">From {conversation.adSourceType === "post" ? "a post" : "an ad"}</span>
      {conversation.adHeadline && <span dir="auto" className="text-foreground">: {conversation.adHeadline}</span>}
      {conversation.adBody && <span dir="auto" className="block truncate text-muted-foreground" title={conversation.adBody}>{conversation.adBody}</span>}</p>
    <span className="hidden shrink-0 text-muted-foreground sm:inline">{[link, formatLeadDate(conversation.adReferredAt, true)].filter(Boolean).join(" · ")}</span>
  </div>;
}

function CustomerPanel({customer, conversation}: {customer: CustomerContextView | null; conversation: ConversationView}) {
  if (!customer) return <div role="status" aria-label="Loading the customer" className="space-y-2"><Skeleton className="h-4 w-2/3" /><Skeleton className="h-3 w-1/2" /><Skeleton className="h-16 w-full" /></div>;
  const {lead, contact} = customer;
  return <div className="space-y-4 text-sm" aria-label="Customer">
    {!conversation.contactId && <p className="rounded-lg border border-dashed border-amber-500/40 bg-amber-500/5 p-3 text-xs text-muted-foreground">Not linked to a customer. Link it to the lead or contact once you have checked who this is.</p>}
    {!conversation.contactId && <CreateLeadLink conversation={conversation} />}
    {contact && <div className="flex items-start gap-3"><ContactAvatar name={contact.fullName} size="sm" />
      <div className="min-w-0"><p className="font-medium">{contact.fullName}</p><p className="break-all text-xs text-muted-foreground">{[contact.phone, contact.email].filter(Boolean).join(" · ")}</p>
        <Link href={`/contacts/${contact.id}`} className="text-xs font-medium text-primary hover:underline">Open contact</Link></div></div>}
    {customer.leadHidden && <p className="text-xs text-muted-foreground">The linked lead is not one you can open.</p>}
    {lead && <div className="space-y-3">
      <div className="rounded-lg border bg-muted/30 p-3"><Link href={`/leads/${lead.id}`} className="font-medium text-primary hover:underline">{lead.fullName}</Link>
        <p className="text-xs text-muted-foreground">{lead.status.replaceAll("_", " ").toLowerCase()} · {lead.assignedMembership?.userProfile?.displayName ?? "Unassigned"}{lead.archivedAt ? " · archived" : ""}</p>
        {(lead.propertyInterest || lead.preferredLocation || lead.bedroomPreference) && <p className="mt-1 text-xs">{[lead.propertyType, lead.bedroomPreference, lead.preferredLocation, lead.propertyInterest].filter(Boolean).join(" · ")}</p>}</div>
      <Section title="Open follow-ups" empty="None" items={lead.followUps.map(item => `${item.title} · ${formatLeadDate(item.dueAt, true)}`)} />
      <Section title="Viewings" empty="None" items={lead.viewings.map(item => `${item.property?.propertyReference ?? "Property"} · ${item.status.toLowerCase()} · ${formatLeadDate(item.scheduledAt, true)}`)} />
      <Section title="Property interests" empty="None" items={lead.interests.map(item => `${item.property?.propertyReference ?? "Property"} · ${item.status.toLowerCase()}`)} />
      <Section title="Calls" empty="None" items={lead.calls.map(item => `${item.direction === "INBOUND" ? "Incoming" : "Outgoing"} · ${CALL_STATUS_LABELS[item.callStatus as CallStatus]}${item.outcome ? ` · ${CALL_OUTCOME_LABELS[item.outcome as CallOutcome]}` : ""} · ${formatLeadDate(item.startedAt, true)}${item.source === "SIMULATED" ? " · simulated" : ""}`)} />
      <Section title="Recent activity" empty="None" items={lead.activities.map(item => `${item.kind.replaceAll("_", " ").toLowerCase()} · ${formatLeadDate(item.createdAt, true)}`)} />
    </div>}
    {customer.others.length > 0 && <div><h4 className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">Other conversations</h4>
      <ul className="space-y-1">{customer.others.map(item => <li key={item.id}><Link href={`/inbox/${item.id}`} prefetch={false} className="text-primary hover:underline"
        onClick={event => { if (inPlace(event)) { event.preventDefault(); openConversation(item.id); } }}>{CHANNEL_LABELS[item.channel as InboxChannel]}</Link>
        <span className="text-xs text-muted-foreground"> · {formatLeadDate(item.lastMessageAt, true)} · {item.lastMessagePreview}</span></li>)}</ul></div>}
  </div>;
}

function Section({title, items, empty}: {title: string; items: string[]; empty: string}) {
  return <div><h4 className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">{title}</h4>
    {items.length ? <ul className="space-y-0.5 text-xs">{items.map((item, index) => <li key={index}>{item}</li>)}</ul> : <p className="text-xs text-muted-foreground">{empty}</p>}</div>;
}

function PanelBlock({icon, title, children}: {icon: ReactNode; title: string; children: ReactNode}) {
  return <section className="space-y-2.5 border-b px-3.5 py-3 last:border-b-0">
    <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">{icon}{title}</h3>{children}</section>;
}

/** One conversation: the contact and controls on top, the thread, the composer, and a details panel (customer, Claude, internal notes). */
export function ConversationPane({conversationId, organizationId, refreshKey, expanded, onExpand, me, onBack, onChanged}: {conversationId: string; organizationId: string; refreshKey: number;
  /** The member's own name and the company's, for filling template blanks. */ me: {name: string; company: string};
  /** The conversation fills the inbox (folders and list hidden). */ expanded: boolean; onExpand: (value: boolean) => void; onBack: () => void; onChanged: () => void}) {
  const [conversation, setConversation] = useState<ConversationView | null>(null);
  const [messages, setMessages] = useState<Message[] | null>(null);
  const [earlier, setEarlier] = useState<string | null>(null);
  const [customer, setCustomer] = useState<CustomerContextView | null>(null);
  const [assigneeOptions, setAssigneeOptions] = useState<Assignee[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState("");
  /** The details panel (customer, Claude, notes): closed until the member opens it, then remembered on this device. */
  const [detailsOpen, setDetails] = usePreference("estateos.inbox.details");
  const scroller = useRef<HTMLDivElement>(null);
  const scrolled = useRef(false);

  const load = useCallback(() => Promise.all([
    communicationsGet<ConversationView>(`/api/inbox/conversations/${conversationId}`, "The conversation could not be loaded."),
    communicationsGet<MessageListView>(`/api/inbox/conversations/${conversationId}/messages`, "Messages could not be loaded."),
    communicationsGet<CustomerContextView>(`/api/inbox/conversations/${conversationId}/customer`, "The customer could not be loaded."),
  ]).then(([detail, list, context]) => { setConversation(detail); setMessages(list.messages); setEarlier(list.earlierCursor); setCustomer(context); setError(null); return detail; },
    problem => { setError(errorMessage(problem, "The conversation could not be loaded.")); return null; }), [conversationId]);
  const replies = useReplies({conversationId, organizationId, onSent: () => { void load(); onChanged(); }});

  useEffect(() => {
    void load().then(detail => {
      if (detail && detail.unreadCount > 0) void communicationsSend(`/api/inbox/conversations/${conversationId}/read`, organizationId, "POST", {}).then(onChanged, () => undefined);
    });
    // Mark read once per opened conversation; later refreshes only reload.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationId]);
  useEffect(() => { if (refreshKey) void load(); }, [refreshKey, load]);
  useEffect(() => { void communicationsGet<Assignee[]>("/api/inbox/assignees").then(setAssigneeOptions, () => setAssigneeOptions([])); }, []);
  // Open on the newest message, like a chat or mail client, and follow each new message as it arrives (sent or
  // received). Loading earlier messages or a refresh with nothing new keeps the member's place.
  const newest = useRef<string | null>(null);
  useLayoutEffect(() => {
    const node = scroller.current;
    const lastId = messages?.length ? messages[messages.length - 1].id : null;
    if (!node || !lastId || lastId === newest.current) return;
    const first = !scrolled.current;
    scrolled.current = true;
    newest.current = lastId;
    const items = node.querySelectorAll<HTMLElement>("[data-direction]");
    const last = items[items.length - 1];
    const top = conversation?.channel === "EMAIL" && last ? Math.max(0, last.offsetTop - node.offsetTop - 16) : node.scrollHeight;
    if (first) node.scrollTop = top;
    else node.scrollTo({top, behavior: "smooth"});
  }, [messages, conversation?.channel]);

  async function act(key: string, path: string, body: unknown, success: string) {
    setBusy(key);
    try { await communicationsSend(path, organizationId, "POST", body); toast.success(success); onChanged(); }
    catch (problem) { toast.error(errorMessage(problem, "The change could not be saved.")); }
    finally { setBusy(null); void load(); }
  }
  async function loadEarlier() {
    if (!earlier) return;
    try {
      const more = await communicationsGet<MessageListView>(`/api/inbox/conversations/${conversationId}/messages?cursor=${encodeURIComponent(earlier)}`, "Earlier messages could not be loaded.");
      setMessages(current => [...more.messages, ...(current ?? [])]);
      setEarlier(more.earlierCursor);
    } catch (problem) { toast.error(errorMessage(problem, "Earlier messages could not be loaded.")); }
  }

  if (error) return <div className="m-4 space-y-2 rounded-xl border border-destructive/30 bg-destructive/5 p-4"><p role="alert" className="text-sm text-destructive">{error}</p><Button size="sm" variant="outline" onClick={onBack}>Back to the inbox</Button></div>;
  if (!conversation || !messages) return <div role="status" aria-label="Loading the conversation" className="flex flex-1 flex-col">
    <div className="flex items-center gap-3 border-b px-4 py-3"><Skeleton className="size-10 rounded-full" /><div className="flex-1 space-y-2"><Skeleton className="h-4 w-48" /><Skeleton className="h-3 w-64" /></div></div>
    <div className="flex-1 space-y-4 p-6"><Skeleton className="h-16 w-2/3" /><Skeleton className="ml-auto h-12 w-1/2" /><Skeleton className="h-24 w-3/4" /></div></div>;

  const name = conversation.contact?.fullName ?? conversation.customerName ?? conversation.customerIdentity;
  const channel = conversation.channel as InboxChannel;
  const email = channel === "EMAIL";
  const state = (status: ConversationStatus, priority: Priority) => act("state", `/api/inbox/conversations/${conversation.id}/state`, {expectedRevision: conversation.revision, status, priority}, "Conversation updated.");
  const lastEmail = email ? messages[messages.length - 1]?.id : null;

  return <div className="flex min-h-0 flex-1 flex-col">
    {/* The contact and the conversation's controls */}
    <header className="border-b">
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 px-3 py-1.5">
        <Button size="icon-sm" variant="ghost" className="lg:hidden" aria-label="Back to the conversation list" onClick={onBack}><ArrowLeft aria-hidden /></Button>
        <ContactAvatar name={name} channel={channel} />
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-base font-semibold leading-tight">{name}</h2>
          <p className="mt-0.5 flex items-center gap-x-1.5 gap-y-1 text-xs text-muted-foreground sm:flex-wrap">
            <span className={cn("shrink-0 font-medium", CHANNEL_TEXT_TONES[channel])}>{CHANNEL_LABELS[channel]}</span><span className="min-w-0 truncate">· {conversation.customerIdentity}</span>
            {email && conversation.channelConnection?.externalAccountReference && <span className="hidden min-w-0 truncate 2xl:inline">· via {conversation.channelConnection.externalAccountReference}</span>}
            {conversation.identityVerified && <Badge variant="secondary" className="h-5 gap-1 px-1 text-[10px] sm:px-1.5" title="Matches the customer record"><ShieldCheck aria-hidden className="size-3" /><span className="sr-only sm:not-sr-only">Matches the customer record</span></Badge>}
            {conversation.simulated && <Badge variant="destructive" className="h-5 text-[10px]">SIMULATED</Badge>}{conversation.optedOut && <Badge variant="destructive" className="h-5 text-[10px]">Opted out</Badge>}</p>
        </div>
        <div className="flex shrink-0 items-center gap-1 2xl:order-last">
          <LinkDialog conversation={conversation} organizationId={organizationId} onDone={() => { void load(); onChanged(); }} />
          <Button size="icon-sm" variant={expanded ? "secondary" : "ghost"} className="hidden lg:inline-flex" aria-label={expanded ? "Show the conversation list (Esc)" : "Expand the conversation"} title={expanded ? "Show the conversation list (Esc)" : "Expand the conversation"}
            aria-pressed={expanded} onClick={() => onExpand(!expanded)}>{expanded ? <Minimize2 aria-hidden /> : <Maximize2 aria-hidden />}</Button>
          <Button size="icon-sm" variant={detailsOpen ? "secondary" : "ghost"} title={detailsOpen ? "Hide customer details" : "Show customer details"} aria-label={detailsOpen ? "Hide customer details" : "Show customer details"} aria-pressed={detailsOpen}
            onClick={() => setDetails(!detailsOpen)}><PanelRight aria-hidden /></Button>
        </div>
      {/* Phones: the three controls side by side with small labels above; wider screens: one labelled row. */}
      <div className="grid w-full grid-cols-3 gap-2 pb-1 text-[11px] sm:flex sm:flex-wrap sm:items-center sm:gap-x-3 sm:gap-y-1 sm:pb-0.5 sm:pl-[2.875rem] sm:text-xs 2xl:w-auto 2xl:pb-0 2xl:pl-0 sm:[&>*]:shrink-0">
        <label className={TOOLBAR_LABEL}>Status<select className={TOOLBAR_SELECT} value={conversation.status} disabled={busy !== null} aria-label="Status"
          onChange={event => void state(event.target.value as ConversationStatus, conversation.priority as Priority)}>
          <option value={conversation.status}>{STATUS_LABELS[conversation.status as ConversationStatus]}</option>
          {conversation.permissions.statuses.map(status => <option key={status} value={status}>{STATUS_LABELS[status]}</option>)}</select></label>
        <label className={TOOLBAR_LABEL}>Priority<select className={TOOLBAR_SELECT} value={conversation.priority} disabled={busy !== null} aria-label="Priority"
          onChange={event => void state(conversation.status as ConversationStatus, event.target.value as Priority)}>
          {PRIORITIES.map(priority => <option key={priority} value={priority}>{PRIORITY_LABELS[priority]}</option>)}</select></label>
        {conversation.permissions.assignOthers ? <label className={TOOLBAR_LABEL}>Assigned to<select className={TOOLBAR_SELECT} value={conversation.assignedMembershipId ?? ""} disabled={busy !== null} aria-label="Assigned to"
          onChange={event => void act("assign", `/api/inbox/conversations/${conversation.id}/assign`, {expectedRevision: conversation.revision, toMembershipId: event.target.value || null}, event.target.value ? "Conversation assigned." : "Conversation unassigned.")}>
          <option value="">Unassigned</option>{assigneeOptions.map(option => <option key={option.id} value={option.id}>{option.name}</option>)}</select></label>
          : <span className={cn(TOOLBAR_LABEL, "font-normal")}><span className="font-medium">Assigned to</span><span className="truncate text-foreground">{conversation.assignedMembership?.userProfile?.displayName ?? "Unassigned"}</span></span>}
        {conversation.permissions.takeForSelf && !conversation.permissions.assignOthers && <Button size="sm" variant="outline" disabled={busy !== null}
          onClick={() => void act("take", `/api/inbox/conversations/${conversation.id}/assign`, {expectedRevision: conversation.revision, toMembershipId: conversation.permissions.me}, "Assigned to you.")}><UserPlus aria-hidden />Assign to me</Button>}
        {busy && <Loader2 aria-label="Saving" className="hidden size-3.5 animate-spin text-muted-foreground sm:block" />}
      </div>
      </div>
      <AdStrip conversation={conversation} />
    </header>

    <div className="relative flex min-h-0 flex-1">
      {/* The thread and the composer */}
      <div className="flex min-w-0 flex-1 flex-col">
        <div ref={scroller} className={cn("min-h-0 flex-1 overflow-y-auto", email ? "bg-muted/20" : "bg-muted/30 bg-[radial-gradient(circle_at_1px_1px,var(--color-border)_1px,transparent_0)] bg-size-[20px_20px]")}>
          <div className={cn("mx-auto w-full", email ? cn("space-y-4 px-2 py-4 sm:px-4", expanded ? "max-w-6xl" : "max-w-5xl") : cn("space-y-2 px-3 py-3 sm:px-6 lg:px-10", expanded ? "max-w-7xl" : "max-w-6xl"))}>
            {email && conversation.subject && <h3 dir="auto" className="px-1 text-xl font-normal leading-snug">{conversation.subject}</h3>}
            {earlier && <div className="flex justify-center"><Button size="sm" variant="outline" className="rounded-full bg-card" onClick={() => void loadEarlier()}>Load earlier messages</Button></div>}
            {messages.length ? <ol className={email ? "space-y-4" : undefined} aria-label="Messages">{messages.map((message, index) => {
              const at = message.providerTimestamp ?? message.createdAt;
              const newDay = !email && (index === 0 || messageDay(at) !== messageDay(messages[index - 1].providerTimestamp ?? messages[index - 1].createdAt));
              const continued = !newDay && index > 0 && messages[index - 1].direction === message.direction;
              return <Fragment key={message.id}>
                {newDay && <DaySeparator value={at} />}
                {email ? <EmailMessage message={message} conversation={conversation} defaultOpen={message.id === lastEmail} />
                  : <MessageBubble message={message} conversationId={conversation.id} continued={continued} />}
              </Fragment>;
            })}</ol>
              : <p className="py-10 text-center text-sm text-muted-foreground">No messages.</p>}
          </div>
        </div>
        <ReplyTray replies={replies} />
        <Composer replies={replies} conversationId={conversation.id} channel={channel} recipient={conversation.customerIdentity}
          templates={channel === "WHATSAPP" && !conversation.simulated && conversation.channelConnectionId ? {source: `/api/inbox/conversations/${conversation.id}/templates`, quickFills: [
            {label: "Customer name", value: name}, {label: "First name", value: (conversation.contact?.fullName ?? conversation.customerName ?? "").trim().split(/\s+/)[0] ?? ""},
            {label: "Your name", value: me.name}, {label: "Company", value: me.company},
          ].filter(fill => fill.value && !/^\+?\d[\d\s]+$/.test(fill.value))} : null}
          notice={conversation.channelConnection?.sendingEnabled ? null : `Sending is not connected for this channel. Replies cannot leave EstateOS until ${channel === "WEBSITE" ? "an email or WhatsApp channel is connected" : "the provider is connected and approved"}.`} />
      </div>

      {/* Details: the customer, Claude and internal notes */}
      <aside aria-label="Conversation details" className={cn("absolute inset-y-0 right-0 z-10 w-full max-w-sm flex-col overflow-y-auto border-l bg-card shadow-xl sm:w-80 2xl:static 2xl:z-auto 2xl:w-72 2xl:shadow-none", detailsOpen ? "flex" : "hidden")}>
        <div className="flex items-center justify-between border-b px-4 py-2.5 2xl:hidden"><p className="text-sm font-semibold">Details</p>
          <Button size="icon-sm" variant="ghost" aria-label="Close details" onClick={() => setDetails(false)}><X aria-hidden /></Button></div>
        <PanelBlock icon={<UserRound aria-hidden className="size-3.5" />} title="Customer"><CustomerPanel customer={customer} conversation={conversation} /></PanelBlock>
        <PanelBlock icon={<Sparkles aria-hidden className="size-3.5" />} title="Claude assistant"><AssistantPanel replies={replies} customer={customer} /></PanelBlock>
        <PanelBlock icon={<StickyNote aria-hidden className="size-3.5" />} title="Internal notes">
          <form className="space-y-2" onSubmit={event => { event.preventDefault(); if (note.trim()) void act("note", `/api/inbox/conversations/${conversation.id}/notes`, {body: note.trim()}, "Note added.").then(() => setNote("")); }}>
            <label htmlFor={`note-${conversation.id}`} className="sr-only">Add an internal note</label>
            <textarea id={`note-${conversation.id}`} value={note} onChange={event => setNote(event.target.value)} rows={2} maxLength={4000} className={cn(textareaClassName, "min-h-16 bg-amber-500/5")} placeholder="Visible to your team only; never sent to the customer." />
            <Button type="submit" size="sm" variant="outline" disabled={busy !== null || !note.trim()}>{busy === "note" && <Loader2 aria-hidden className="animate-spin" />}Add note</Button>
          </form>
          {conversation.notes.length ? <ul className="space-y-2" aria-label="Notes">{conversation.notes.map(item => <li key={item.id} className="rounded-lg border border-amber-500/20 bg-amber-500/5 p-2.5 text-sm">
            <p dir="auto" className="whitespace-pre-wrap">{item.body}</p><p className="mt-1 text-[11px] text-muted-foreground">{item.author.displayName} · {formatLeadDate(item.createdAt, true)}</p></li>)}</ul>
            : <p className="text-xs text-muted-foreground">No notes yet.</p>}
        </PanelBlock>
      </aside>
    </div>
  </div>;
}
