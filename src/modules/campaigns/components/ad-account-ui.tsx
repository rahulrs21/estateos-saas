import type { ReactNode } from "react";
import { CircleAlert } from "lucide-react";
import { cn } from "@/lib/utils";

/*
 * The Ad accounts page's shared layout: one card per ad platform (Meta, Google Ads), each with its connect action, its
 * notices, its connected accounts and, at the foot, an optional tip. Cards sit side by side on wide screens and stack on
 * phones, where each account's actions take the full width.
 */

export function ProviderCard({ id, mark, markClass, title, description, action, testId, children, footer }: {
  id: string; mark: string; markClass: string; title: string; description: string; action?: ReactNode; testId?: string; children: ReactNode; footer?: ReactNode;
}) {
  return <section aria-labelledby={id} data-testid={testId} className="flex min-w-0 flex-col overflow-hidden rounded-xl border bg-card">
    <header className="flex flex-col gap-3 border-b p-4 sm:flex-row sm:items-start">
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <span aria-hidden className={cn("flex size-9 shrink-0 items-center justify-center rounded-lg text-sm font-semibold", markClass)}>{mark}</span>
        <div className="min-w-0"><h2 id={id} className="font-semibold leading-tight">{title}</h2><p className="mt-0.5 text-xs leading-5 text-muted-foreground">{description}</p></div>
      </div>
      {action && <div className="shrink-0 [&>button]:w-full sm:[&>button]:w-auto">{action}</div>}
    </header>
    <div className="flex-1">{children}</div>
    {footer && <div className="border-t bg-muted/20 px-4 py-3">{footer}</div>}
  </section>;
}

/** A notice inside a card: a success, a problem, or a setting still missing on this server. */
export function CardNotice({ tone, children }: { tone: "success" | "error" | "warning"; children: ReactNode }) {
  return <p role={tone === "error" ? "alert" : "status"} className={cn("mx-4 mt-4 rounded-lg border px-3 py-2.5 text-sm",
    tone === "success" ? "border-emerald-500/30 bg-emerald-500/5" : tone === "error" ? "border-destructive/30 bg-destructive/5 text-destructive" : "border-amber-500/30 bg-amber-500/5")}>{children}</p>;
}

export function ConnectionBadge({ needsReconnect }: { needsReconnect: boolean }) {
  return needsReconnect
    ? <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-destructive/40 px-2 py-0.5 text-[11px] font-medium text-destructive"><span aria-hidden className="size-1.5 rounded-full bg-destructive" />Connect again</span>
    : <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium"><span aria-hidden className="size-1.5 rounded-full bg-emerald-500" />Connected</span>;
}

/** One connected account: its name and state, its details, when it was last read, any error, and its actions. */
export function AccountRow({ testId, name, needsReconnect, details, lastRead, errorCode, actions }: {
  testId: string; name: string; needsReconnect: boolean; details: string; lastRead: string; errorCode: string | null; actions: ReactNode;
}) {
  return <li className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center" data-testid={testId}>
    <div className="min-w-0 flex-1 space-y-0.5">
      <p className="flex min-w-0 items-center gap-2"><span className="truncate font-medium" title={name}>{name}</span><ConnectionBadge needsReconnect={needsReconnect} /></p>
      <p className="truncate text-xs text-muted-foreground" title={details}>{details}</p>
      <p className="text-xs text-muted-foreground">{lastRead}</p>
      {errorCode && <p className="flex items-center gap-1 text-xs text-destructive"><CircleAlert className="size-3.5 shrink-0" aria-hidden="true" />Last attempt failed ({errorCode}).</p>}
    </div>
    <div className="grid grid-cols-2 gap-2 sm:flex sm:shrink-0">{actions}</div>
  </li>;
}

/** No account connected yet on this platform. */
export function NoAccounts({ title, description }: { title: string; description: string }) {
  return <div className="px-4 py-8 text-center"><p className="text-sm font-medium">{title}</p><p className="mx-auto mt-1 max-w-sm text-xs text-muted-foreground">{description}</p></div>;
}
