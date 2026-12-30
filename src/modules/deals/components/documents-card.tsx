"use client";

import { useId, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { CircleCheck, CircleDashed, CircleMinus, FileText, ImageIcon, LoaderCircle, Plus, ShieldCheck, Trash2, Undo2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { leadUpload } from "@/modules/leads/client";
import { formatLeadDate, LeadField, LeadFormMessage, textareaClassName } from "@/modules/leads/components/lead-ui";
import { CHECKLIST_STATE_LABELS, DOCUMENT_LABELS, DOCUMENT_TYPES, formatFileSize, MAX_DOCUMENT_BYTES, type DocumentItem } from "../documents";
import { DEAL_STAGE_LABELS, type DealStage } from "../model";
import type { ChecklistRow, DealFile, DealPageData } from "../types";
import { useDealAction } from "./use-deal-action";

const ACCEPT = Object.keys(DOCUMENT_TYPES).join(",");
const fileProblem = (file: File) => !Object.hasOwn(DOCUMENT_TYPES, file.type) ? "Choose a PDF, JPEG, PNG or WebP file." : file.size > MAX_DOCUMENT_BYTES ? "Files must be 20 MB or smaller." : !file.size ? "This file is empty." : "";
const fileTitle = (file: DealFile) => file.label ?? DOCUMENT_LABELS[file.item];

function useUpload(data: DealPageData) {
  const router = useRouter();
  const [busy, setBusy] = useState<DocumentItem | null>(null);
  const [error, setError] = useState("");
  async function upload(file: File, details: { item: DocumentItem; label?: string; identity?: boolean }) {
    if (busy) return false;
    const problem = fileProblem(file);
    if (problem) { setError(problem); return false; }
    setBusy(details.item); setError("");
    try {
      await leadUpload(`/api/deals/${data.deal.id}/documents`, file, { "X-File-Name": file.name, "X-Document-Item": details.item, "X-Document-Label": details.label ?? "", "X-Document-Identity": details.identity ? "1" : "" }, data.organizationId);
      toast.success("Document added."); router.refresh();
      return true;
    } catch (caught) { setError(caught instanceof Error ? caught.message : "The file could not be uploaded. Please try again."); return false; }
    finally { setBusy(null); }
  }
  return { upload, busy, error, setError };
}

type Ask = { kind: "NOT_NEEDED"; item: DocumentItem } | { kind: "DELETE"; file: DealFile };
/** The two decisions that need a reason. */
function ReasonDialog({ ask, data, onClose }: { ask: Ask; data: DealPageData; onClose: () => void }) {
  const id = useId(), { run, pending, error } = useDealAction(data.organizationId), deleting = ask.kind === "DELETE";
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const reason = String(new FormData(event.currentTarget).get("reason") ?? ""), path = `/api/deals/${data.deal.id}`;
    const saved = ask.kind === "DELETE" ? await run(`${path}/documents/${ask.file.id}/delete`, { reason }, "Document deleted for good.") : await run(`${path}/checklist`, { needed: false, item: ask.item, reason }, "Marked as not needed.");
    if (saved) onClose();
  }
  return <Dialog open onOpenChange={open => { if (!open && !pending) onClose(); }}>
    <DialogContent showCloseButton={!pending} className="max-w-[calc(100%-1rem)] gap-4 p-5 sm:max-w-md sm:p-6">
      <DialogHeader className="pr-6"><DialogTitle className="text-lg">{deleting ? "Delete this document for good?" : `${DOCUMENT_LABELS[ask.item]} not needed?`}</DialogTitle>
        <DialogDescription>{ask.kind === "DELETE" ? `${fileTitle(ask.file)}: ${ask.file.name}. This cannot be undone. UAE brokers must keep client and transaction records for at least five years, so delete only a wrong file or one past that time.` : "It stops counting as missing on this deal. You can change this later."}</DialogDescription></DialogHeader>
      <form onSubmit={submit} aria-busy={pending} className="space-y-4">
        <LeadField id={`${id}-reason`} label="Reason *"><textarea id={`${id}-reason`} name="reason" required minLength={3} maxLength={deleting ? 500 : 300} className={cn(textareaClassName, "min-h-20")} /></LeadField>
        <LeadFormMessage message={error} />
        <div className="flex justify-end gap-2"><Button type="button" variant="outline" disabled={pending} onClick={onClose}>Cancel</Button><Button type="submit" variant={deleting ? "destructive" : "default"} disabled={pending}>{pending && <LoaderCircle className="animate-spin" aria-hidden="true" />}{deleting ? "Delete for good" : "Not needed"}</Button></div>
      </form>
    </DialogContent>
  </Dialog>;
}

/** Papers outside the checklist, with a name typed in. */
function OtherDocumentDialog({ data, onClose }: { data: DealPageData; onClose: () => void }) {
  const id = useId(), { upload, busy, error, setError } = useUpload(data);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget), file = form.get("file");
    if (!(file instanceof File) || !file.name) { setError("Choose a file."); return; }
    if (await upload(file, { item: "OTHER", label: String(form.get("label") ?? "").trim(), identity: form.get("identity") === "on" })) onClose();
  }
  return <Dialog open onOpenChange={open => { if (!open && !busy) onClose(); }}>
    <DialogContent showCloseButton={!busy} className="max-w-[calc(100%-1rem)] gap-4 p-5 sm:max-w-md sm:p-6">
      <DialogHeader className="pr-6"><DialogTitle className="text-lg">Add another document</DialogTitle><DialogDescription>For a paper that is not on the checklist.</DialogDescription></DialogHeader>
      <form onSubmit={submit} aria-busy={Boolean(busy)} className="space-y-4">
        <LeadField id={`${id}-label`} label="What is it? *"><Input id={`${id}-label`} name="label" required maxLength={120} placeholder="Power of attorney" className="h-10" /></LeadField>
        <LeadField id={`${id}-file`} label="File *"><Input id={`${id}-file`} name="file" type="file" required accept={ACCEPT} className="h-10 pt-2" /></LeadField>
        <label className="flex items-start gap-2.5 text-sm"><input type="checkbox" name="identity" className="mt-0.5 size-4 accent-primary" /><span>This is an identity document<span className="block text-xs text-muted-foreground">Tick this for a passport or Emirates ID, so every opening is recorded.</span></span></label>
        <LeadFormMessage message={error} />
        <div className="flex justify-end gap-2"><Button type="button" variant="outline" disabled={Boolean(busy)} onClick={onClose}>Cancel</Button><Button type="submit" disabled={Boolean(busy)}>{busy && <LoaderCircle className="animate-spin" aria-hidden="true" />}Add document</Button></div>
      </form>
    </DialogContent>
  </Dialog>;
}

const STATE_ICONS = { RECEIVED: <CircleCheck className="size-4 text-emerald-600" aria-hidden="true" />, NOT_NEEDED: <CircleMinus className="size-4 text-muted-foreground" aria-hidden="true" />, MISSING: <CircleDashed className="size-4 text-amber-600" aria-hidden="true" />, OPTIONAL: <CircleDashed className="size-4 text-muted-foreground/60" aria-hidden="true" /> };

export function DocumentsCard({ data }: { data: DealPageData }) {
  const { deal, documents, administers } = data, path = `/api/deals/${deal.id}`;
  const { upload, busy, error, setError } = useUpload(data), action = useDealAction(data.organizationId);
  const [ask, setAsk] = useState<Ask | null>(null), [adding, setAdding] = useState(false);
  const picker = useRef<HTMLInputElement>(null), wanted = useRef<DocumentItem | null>(null);
  const locked = Boolean(busy) || action.pending;
  /** An older upload error would read as if it were about this change. */
  const act = (address: string, body: unknown, message: string) => { setError(""); void action.run(address, body, message); };
  const decide = (next: Ask) => { setError(""); action.setError(""); setAsk(next); };
  const counted = documents.items.filter(row => row.stage !== null && row.state !== "NOT_NEEDED"), received = counted.filter(row => row.state === "RECEIVED").length;
  const stages = [...new Set(documents.items.map(row => row.stage))];

  const choose = (item: DocumentItem) => { wanted.current = item; setError(""); action.setError(""); picker.current?.click(); };
  const chosen = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0], item = wanted.current;
    event.target.value = "";
    if (file && item) void upload(file, { item });
  };

  /** A PDF is saved; a photo opens in its own tab. */
  const fileRow = (file: DealFile, show: "ACTIVE" | "REMOVED" | "UNFINISHED" = "ACTIVE") => {
    const photo = file.contentType.startsWith("image/"), Icon = photo ? ImageIcon : FileText;
    return <li key={file.id} className="flex items-start gap-2.5 py-1.5 text-sm"><Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      <div className="min-w-0 flex-1">{file.label && <p className="font-medium break-words">{file.label}</p>}{show !== "ACTIVE" && !file.label && <p className="font-medium">{DOCUMENT_LABELS[file.item]}</p>}
        {show === "ACTIVE" ? <a href={`${path}/documents/${file.id}/content`} {...(photo ? { target: "_blank", rel: "noopener" } : {})} className="break-all underline-offset-4 hover:underline">{file.name}</a> : <p className="break-all text-muted-foreground">{file.name}</p>}
        <p className="text-xs text-muted-foreground">{formatFileSize(file.size)} · {file.uploadedBy} · {formatLeadDate(file.uploadedAt, true)}{file.identity && <span className="ml-1.5 inline-flex items-center gap-1"><ShieldCheck className="size-3" aria-hidden="true" />ID, openings recorded</span>}</p></div>
      {show === "ACTIVE" && file.canRemove && <Button variant="ghost" size="icon-sm" disabled={locked} aria-label={`Remove ${file.name}`} onClick={() => act(`${path}/documents/${file.id}/remove`, {}, "Document removed. You can restore it below.")}><Trash2 aria-hidden="true" /></Button>}
      {show === "REMOVED" && <Button variant="ghost" size="sm" disabled={locked} aria-label={`Restore ${file.name}`} onClick={() => act(`${path}/documents/${file.id}/restore`, {}, "Document restored.")}><Undo2 aria-hidden="true" />Restore</Button>}
      {show !== "ACTIVE" && administers && <Button variant="ghost" size="sm" disabled={locked} aria-label={`Delete ${file.name} for good`} className="text-destructive" onClick={() => decide({ kind: "DELETE", file })}>Delete</Button>}
    </li>;
  };
  const itemRow = (row: ChecklistRow) => <li key={row.item} data-document={row.item} data-state={row.state} className="py-2.5">
    <div className="flex items-center gap-2.5">{STATE_ICONS[row.state]}<div className="min-w-0 flex-1"><p className="text-sm font-medium">{DOCUMENT_LABELS[row.item]}</p><p className="text-xs break-words text-muted-foreground">{CHECKLIST_STATE_LABELS[row.state]}{row.reason && `: ${row.reason}${row.markedBy ? ` (${row.markedBy})` : ""}`}</p></div>
      {documents.canOpen && <div className="flex shrink-0 items-center gap-1">
        {row.state === "MISSING" && <Button variant="ghost" size="sm" disabled={locked} aria-label={`${DOCUMENT_LABELS[row.item]} is not needed`} onClick={() => decide({ kind: "NOT_NEEDED", item: row.item })}>Not needed</Button>}
        {row.state === "NOT_NEEDED" && <Button variant="ghost" size="sm" disabled={locked} aria-label={`${DOCUMENT_LABELS[row.item]} is needed`} onClick={() => act(`${path}/checklist`, { needed: true, item: row.item }, "Back on the checklist.")}>Needed</Button>}
        <Button variant="outline" size="sm" disabled={locked} aria-label={`Upload ${DOCUMENT_LABELS[row.item]}`} onClick={() => choose(row.item)}>{busy === row.item ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <Upload aria-hidden="true" />}<span className="hidden sm:inline">{busy === row.item ? "Uploading" : row.files.length ? "Add" : "Upload"}</span></Button></div>}</div>
    {row.files.length > 0 && <ul className="mt-1 ml-6.5">{row.files.map(file => fileRow(file))}</ul>}
  </li>;
  const group = (stage: DealStage | null) => <section key={stage ?? "company"} className="pt-3 first:pt-0"><h3 className="text-xs font-medium text-muted-foreground">{stage ? DEAL_STAGE_LABELS[stage] : "When a client is a company"}</h3><ul className="divide-y">{documents.items.filter(row => row.stage === stage).map(itemRow)}</ul></section>;

  return <Card className="gap-4 py-4 shadow-xs ring-border" data-testid="deal-documents"><CardHeader className="flex flex-row items-center justify-between gap-3 px-5"><CardTitle role="heading" aria-level={2}>Documents</CardTitle><p className="text-xs text-muted-foreground tabular-nums">{received} of {counted.length} received</p></CardHeader>
    <CardContent className="px-5" aria-busy={locked}>
      <input ref={picker} type="file" accept={ACCEPT} className="hidden" aria-hidden="true" tabIndex={-1} onChange={chosen} data-testid="document-picker" />
      <LeadFormMessage message={error || action.error} />
      {stages.map(group)}
      {(documents.canOpen || documents.others.length > 0) && <section className="border-t pt-3"><div className="flex items-center justify-between gap-3"><h3 className="text-xs font-medium text-muted-foreground">Other documents</h3>{documents.canOpen && <Button variant="ghost" size="sm" disabled={locked} onClick={() => { setError(""); action.setError(""); setAdding(true); }}><Plus aria-hidden="true" />Add other</Button>}</div>
        {documents.others.length > 0 && <ul>{documents.others.map(file => fileRow(file))}</ul>}</section>}
      {documents.removed.length > 0 && <details className="mt-3 border-t pt-3 text-sm"><summary className="cursor-pointer text-muted-foreground">Removed ({documents.removed.length})</summary><ul className="mt-1">{documents.removed.map(file => fileRow(file, "REMOVED"))}</ul></details>}
      {documents.unfinished.length > 0 && <div className="mt-3 border-t pt-3 text-sm"><p className="text-muted-foreground">These uploads or deletions stopped halfway. Delete them to finish.</p><ul className="mt-1">{documents.unfinished.map(file => fileRow(file, "UNFINISHED"))}</ul></div>}
      <p className="mt-3 border-t pt-3 text-xs leading-5 text-muted-foreground">{documents.canOpen ? "PDF or photo, up to 20 MB. Only the responsible agent, owners and administrators can open these files. Files are not scanned for viruses." : "Only the responsible agent, owners and administrators can open the files."}</p>
    </CardContent>
    {ask && <ReasonDialog ask={ask} data={data} onClose={() => setAsk(null)} />}
    {adding && <OtherDocumentDialog data={data} onClose={() => setAdding(false)} />}
  </Card>;
}
