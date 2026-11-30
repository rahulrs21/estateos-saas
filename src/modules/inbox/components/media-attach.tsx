"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Building2, FileText, Film, ImageIcon, Loader2, Paperclip, Search, Upload, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { communicationsGet, errorMessage } from "@/modules/communications/client";
import { MAX_MEDIA_BYTES, MEDIA_ACCEPT, MEDIA_LIMITS, whatsappMediaKind, type MediaKind } from "../outbound-media";
import type { PropertyMediaView } from "../server/outbound-media";

/** A file waiting in the message box (Phase 7G.2): from this computer, or a property's file (copied on the server). */
export type ChosenMedia =
  | {source: "UPLOAD"; file: File; kind: MediaKind | null; fileName: string; sizeBytes: number}
  | {source: "PROPERTY"; mediaId: string; kind: MediaKind; fileName: string; sizeBytes: number; property: string};

const KIND_ICON = {IMAGE: ImageIcon, VIDEO: Film, DOCUMENT: FileText} as const;
const MEDIA_KIND_LABEL: Record<string, string> = {PROPERTY_PHOTO: "Photo", FLOOR_PLAN: "Floor plan", BROCHURE: "Brochure", DOCUMENT: "Document"};
export const formatSize = (bytes: number) => bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;

/** The browser's type is only a hint for early feedback; the server checks the file's content again. */
function localCheck(file: File): {ok: true; kind: MediaKind | null} | {ok: false; message: string} {
  if (file.size > MAX_MEDIA_BYTES) return {ok: false, message: `Files can be at most ${MEDIA_LIMITS.DOCUMENT.bytes / 1024 / 1024} MB on WhatsApp (photos 5 MB, videos 16 MB).`};
  if (!file.type) return {ok: true, kind: null};
  const check = whatsappMediaKind({mimeType: file.type}, file.size);
  if (check.ok) return {ok: true, kind: check.kind};
  // Office types vary by browser: leave those to the server's content check.
  return file.type.startsWith("application/") ? {ok: true, kind: null} : check;
}

/** The chosen file in the message box, with a way to remove it. */
export function ChosenMediaChip({media, onRemove, disabled}: {media: ChosenMedia; onRemove: () => void; disabled: boolean}) {
  // A local preview of a photo from this computer (never uploaded until Send), released when the file changes.
  const preview = useMemo(() => media.source === "UPLOAD" && media.kind === "IMAGE" ? URL.createObjectURL(media.file) : null, [media]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  const Icon = media.kind ? KIND_ICON[media.kind] : Paperclip;
  const src = media.source === "PROPERTY" && media.kind === "IMAGE" ? `/api/inventory/media/${media.mediaId}/content` : preview;
  return <div className="flex items-center gap-2.5 rounded-lg border bg-muted/40 p-1.5 pr-2" data-testid="composer-attachment">
    {src ? <>
      {/* eslint-disable-next-line @next/next/no-img-element -- a private, authorized file: never through the public image optimizer */}
      <img src={src} alt="" className="size-11 shrink-0 rounded-md object-cover" /></> : <span className="flex size-11 shrink-0 items-center justify-center rounded-md bg-background"><Icon aria-hidden className="size-5 text-muted-foreground" /></span>}
    <div className="min-w-0 flex-1">
      <p className="truncate text-sm font-medium" title={media.fileName}>{media.fileName}</p>
      <p className="truncate text-xs text-muted-foreground">{media.kind ? MEDIA_LIMITS[media.kind].label : "File"} · {formatSize(media.sizeBytes)}{media.source === "PROPERTY" ? ` · from ${media.property}` : ""}</p>
    </div>
    <Button type="button" size="icon-xs" variant="ghost" aria-label="Remove the file" title="Remove the file" disabled={disabled} onClick={onRemove}><XCircle aria-hidden /></Button>
  </div>;
}

/** Attach: one file per message, from this computer or a property this member may open. */
export function AttachDialog({open, onOpenChange, conversationId, onChosen}: {open: boolean; onOpenChange: (open: boolean) => void; conversationId: string; onChosen: (media: ChosenMedia) => void}) {
  const [tab, setTab] = useState<"computer" | "property">("computer");
  const [problem, setProblem] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  function chooseFile(file: File | undefined) {
    if (!file) return;
    const check = localCheck(file);
    if (!check.ok) { setProblem(check.message); return; }
    setProblem(null);
    onChosen({source: "UPLOAD", file, kind: check.kind, fileName: file.name, sizeBytes: file.size});
  }
  return <Dialog open={open} onOpenChange={value => { onOpenChange(value); if (!value) setProblem(null); }}>
    <DialogContent className="max-h-[90svh] grid-cols-[minmax(0,1fr)] overflow-y-auto sm:max-w-2xl">
      <DialogHeader><DialogTitle>Attach a file</DialogTitle>
        <DialogDescription>One photo, video or document per message, with an optional caption. It goes through the same checks and approval as any reply.</DialogDescription></DialogHeader>
      <div role="tablist" aria-label="Where the file comes from" className="inline-flex w-fit rounded-lg border bg-muted/40 p-0.5 text-sm">
        {(["computer", "property"] as const).map(value => <button key={value} type="button" role="tab" aria-selected={tab === value} onClick={() => setTab(value)}
          className={cn("flex items-center gap-1.5 rounded-md px-3 py-1.5", tab === value ? "bg-background font-medium shadow-xs" : "text-muted-foreground hover:text-foreground")}>
          {value === "computer" ? <><Upload aria-hidden className="size-3.5" />From this computer</> : <><Building2 aria-hidden className="size-3.5" />From a property</>}</button>)}
      </div>
      {tab === "computer" ? <div className="space-y-3">
        <button type="button" onClick={() => input.current?.click()} onDragOver={event => event.preventDefault()}
          onDrop={event => { event.preventDefault(); chooseFile(event.dataTransfer.files[0]); }}
          className="flex w-full flex-col items-center gap-2 rounded-xl border border-dashed px-4 py-8 text-center text-sm hover:border-ring hover:bg-muted/30">
          <Upload aria-hidden className="size-6 text-muted-foreground" />
          <span className="font-medium">Choose a file, or drop it here</span>
          <span className="text-xs text-muted-foreground">Photos JPEG or PNG up to 5 MB · Videos MP4 up to 16 MB · PDF, Word, Excel or PowerPoint up to 25 MB</span>
        </button>
        <input ref={input} type="file" accept={MEDIA_ACCEPT} className="sr-only" data-testid="attach-file-input" aria-label="File to attach"
          onChange={event => { chooseFile(event.target.files?.[0]); event.target.value = ""; }} />
        {problem && <p role="alert" className="text-sm text-destructive">{problem}</p>}
      </div> : <PropertyMedia conversationId={conversationId} onChosen={onChosen} />}
    </DialogContent>
  </Dialog>;
}

function PropertyMedia({conversationId, onChosen}: {conversationId: string; onChosen: (media: ChosenMedia) => void}) {
  const [query, setQuery] = useState("");
  const [view, setView] = useState<PropertyMediaView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let cancelled = false;
    const term = query.trim();
    const timer = setTimeout(() => {
      setLoading(true);
      communicationsGet<PropertyMediaView>(`/api/inbox/conversations/${conversationId}/property-media${term.length >= 2 ? `?q=${encodeURIComponent(term)}` : ""}`, "Property files could not be loaded.")
        .then(data => { if (!cancelled) { setView(data); setError(null); } }, problem => { if (!cancelled) setError(errorMessage(problem, "Property files could not be loaded.")); })
        .finally(() => { if (!cancelled) setLoading(false); });
    }, term ? 300 : 0);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [conversationId, query]);
  return <div className="space-y-3">
    <div className="relative">
      <Search aria-hidden className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      <label htmlFor="property-media-search" className="sr-only">Search properties</label>
      <Input id="property-media-search" value={query} onChange={event => setQuery(event.target.value)} maxLength={80} placeholder="Search by property reference, community or unit" className="pl-8" />
    </div>
    {view?.note && <p className="text-xs text-muted-foreground">{view.note}</p>}
    {error ? <p role="alert" className="text-sm text-destructive">{error}</p>
      : !view && loading ? <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 aria-hidden className="size-4 animate-spin" />Loading property files…</p>
      : view && !view.properties.length ? <p className="rounded-lg border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
        {view.searched ? "No property you can open matches this search." : "The linked lead has no shortlisted properties. Search for a property by its reference, community or unit."}</p>
      : <ul className={cn("max-h-[55svh] space-y-3 overflow-y-auto", loading && "opacity-60")} data-testid="property-media-list">{view?.properties.map(property =>
        <li key={property.id} className="rounded-lg border">
          <div className="flex flex-wrap items-baseline gap-x-2 border-b bg-muted/30 px-3 py-2">
            <span className="text-sm font-medium">{property.reference}</span>
            {property.label && <span className="min-w-0 truncate text-xs text-muted-foreground">{property.label}</span>}
            {property.shortlisted && <span className="ml-auto text-[11px] font-medium text-primary">Shortlisted for this lead</span>}
          </div>
          {property.media.length ? <ul className="divide-y">{property.media.map(item => {
            const Icon = item.kind ? KIND_ICON[item.kind] : FileText;
            return <li key={item.id} className="flex items-center gap-2.5 px-3 py-2">
              {item.contentType.startsWith("image/") ? <>
                {/* eslint-disable-next-line @next/next/no-img-element -- a private, authorized file: never through the public image optimizer */}
                <img src={`/api/inventory/media/${item.id}/content`} alt="" loading="lazy" className="size-10 shrink-0 rounded object-cover" /></>
                : <span className="flex size-10 shrink-0 items-center justify-center rounded bg-muted"><Icon aria-hidden className="size-4 text-muted-foreground" /></span>}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm" title={item.fileName}>{item.fileName}</p>
                <p className={cn("truncate text-xs", item.sendable ? "text-muted-foreground" : "text-amber-700 dark:text-amber-300")} title={item.reason ?? undefined}>
                  {MEDIA_KIND_LABEL[item.mediaKind] ?? "File"} · {formatSize(item.sizeBytes)}{item.reason ? ` · ${item.reason}` : ""}</p>
              </div>
              <Button type="button" size="xs" variant="outline" disabled={!item.sendable || !item.kind} data-testid="attach-property-file"
                onClick={() => item.kind && onChosen({source: "PROPERTY", mediaId: item.id, kind: item.kind, fileName: item.fileName, sizeBytes: item.sizeBytes, property: property.reference})}>Attach</Button>
            </li>;
          })}</ul> : <p className="px-3 py-2 text-xs text-muted-foreground">This property has no photos or documents yet.</p>}
        </li>)}</ul>}
  </div>;
}
