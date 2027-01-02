import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { DEAL_STATUS_LABELS, type DealStage, type DealStatus } from "../model";

/** The colour of each stage, the same on the board, the list and the deal page. */
export const STAGE_DOTS: Record<DealStage, string> = {
  OFFER: "bg-blue-500", RESERVED: "bg-violet-500", FORM_F_SIGNED: "bg-violet-500", CONTRACT_SIGNED: "bg-violet-500", SPA_SIGNED: "bg-amber-500", NOC_RECEIVED: "bg-amber-500",
  OQOOD_REGISTERED: "bg-emerald-500", TRANSFERRED: "bg-emerald-500", EJARI_REGISTERED: "bg-emerald-500",
};
const STATUS_CLASSES: Record<DealStatus, string> = {
  OPEN: "border-blue-500/20 bg-blue-500/10 text-blue-700 dark:text-blue-300",
  WON: "border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  LOST: "border-border bg-muted text-muted-foreground",
};
export function DealStatusBadge({ status }: { status: DealStatus }) {
  return <Badge variant="outline" className={cn("gap-1.5 px-2 py-0.5 text-[11px] font-medium", STATUS_CLASSES[status])}><span className="size-1.5 rounded-full bg-current" aria-hidden="true" />{DEAL_STATUS_LABELS[status]}</Badge>;
}
export function ApprovalBadge() {
  return <Badge variant="outline" className="border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:text-amber-300">Waiting for approval</Badge>;
}
/** What the money on a deal is called. */
export const priceLabel = (type: string) => type === "RENTAL" ? "Yearly rent" : "Price";
