import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { FEE_STATUS_LABELS, SHARE_STATUS_LABELS, type FeeStatus, type ShareStatus } from "../commission";

const TONES = { quiet: "border-border bg-muted text-muted-foreground", waiting: "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300", done: "border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" };
const Tag = ({ tone, children }: { tone: keyof typeof TONES; children: string }) => <Badge variant="outline" className={cn("px-2 py-0.5 text-[11px] font-medium whitespace-nowrap", TONES[tone])}>{children}</Badge>;

export const FeeStatusBadge = ({ status }: { status: FeeStatus }) => <Tag tone={status === "RECEIVED" ? "done" : status === "INVOICED" ? "waiting" : "quiet"}>{FEE_STATUS_LABELS[status]}</Tag>;
export const ShareStatusBadge = ({ status }: { status: ShareStatus }) => <Tag tone={status === "PAID" ? "done" : status === "DUE" ? "waiting" : "quiet"}>{SHARE_STATUS_LABELS[status]}</Tag>;
