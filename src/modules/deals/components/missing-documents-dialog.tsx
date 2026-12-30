"use client";

import { LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { LeadFormMessage } from "@/modules/leads/components/lead-ui";
import { DEAL_STAGE_LABELS, type DealStage } from "../model";
import type { DealCard } from "../types";
import { useDealAction } from "./use-deal-action";

/** Shown when a step forward finds papers missing. It names them; the person decides. */
export function MissingDocumentsDialog({ deal, stage, message, organizationId, onClose }: { deal: DealCard; stage: DealStage; message: string; organizationId: string; onClose: () => void }) {
  const { run, pending, error } = useDealAction(organizationId);
  const move = async () => { if (await run(`/api/deals/${deal.id}/move`, { action: "STAGE", revision: deal.revision, stage, acceptMissing: true }, `${deal.client} moved to ${DEAL_STAGE_LABELS[stage]}.`)) onClose(); };
  return <Dialog open onOpenChange={open => { if (!open && !pending) onClose(); }}>
    <DialogContent showCloseButton={!pending} className="max-w-[calc(100%-1rem)] gap-4 p-5 sm:max-w-md sm:p-6">
      <DialogHeader className="pr-6"><DialogTitle className="text-lg">Some documents are missing</DialogTitle><DialogDescription>{message}</DialogDescription></DialogHeader>
      <p className="text-sm text-muted-foreground">You can move the deal now and add them later.</p>
      <LeadFormMessage message={error} />
      <div className="flex justify-end gap-2"><Button type="button" variant="outline" disabled={pending} onClick={onClose}>Cancel</Button><Button type="button" disabled={pending} onClick={() => void move()}>{pending && <LoaderCircle className="animate-spin" aria-hidden="true" />}Move anyway</Button></div>
    </DialogContent>
  </Dialog>;
}
