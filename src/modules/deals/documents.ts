import { DOCUMENT_LABELS, type DocumentItem } from "./document-items";
import { DEAL_STAGE_LABELS, STAGES_BY_TYPE, type DealStage, type DealType } from "./model";

/*
 * The documents of a deal (docs/DEALS_PLAN.md#d3-plan-documents): which papers each kind of deal needs, by which stage,
 * and what is still missing. A missing paper warns, it never stops a deal. No database, React or Next.js here.
 */

export { DOCUMENT_ITEMS, DOCUMENT_LABELS, type DocumentItem } from "./document-items";
/** Passports and Emirates IDs: every opening of one is recorded. */
const IDENTITY: readonly DocumentItem[] = ["BUYER_ID", "SELLER_ID", "TENANT_ID", "LANDLORD_ID", "OWNER_IDS"];
export const isIdentityItem = (item: DocumentItem) => IDENTITY.includes(item);

/** What each kind of deal needs, by the stage it is needed at. */
const REQUIRED: Record<DealType, readonly (readonly [DealStage, readonly DocumentItem[]])[]> = {
  OFF_PLAN_SALE: [["OFFER", ["BUYER_ID", "BOOKING_FORM"]], ["RESERVED", ["BOOKING_RECEIPT"]], ["SPA_SIGNED", ["SPA"]], ["OQOOD_REGISTERED", ["OQOOD"]]],
  READY_SALE: [["OFFER", ["BUYER_ID", "SELLER_ID", "FORM_A", "FORM_B", "TITLE_DEED"]], ["FORM_F_SIGNED", ["FORM_F", "DEPOSIT_PROOF"]], ["NOC_RECEIVED", ["NOC"]], ["TRANSFERRED", ["NEW_TITLE_DEED"]]],
  RENTAL: [["OFFER", ["TENANT_ID", "LANDLORD_ID", "TITLE_DEED"]], ["CONTRACT_SIGNED", ["TENANCY_CONTRACT", "CHEQUE_COPIES"]], ["EJARI_REGISTERED", ["EJARI"]]],
};
/** Only when a client is a company, so never missing. */
const OPTIONAL: readonly DocumentItem[] = ["TRADE_LICENCE", "OWNER_IDS"];

export interface ChecklistEntry { item: DocumentItem; stage: DealStage | null }
export const checklistFor = (type: DealType): ChecklistEntry[] => [
  ...REQUIRED[type].flatMap(([stage, items]) => items.map(item => ({ item, stage }))),
  ...OPTIONAL.map(item => ({ item, stage: null })),
];
export const inChecklist = (type: DealType, item: string) => checklistFor(type).some(entry => entry.item === item);

export type ChecklistState = "RECEIVED" | "NOT_NEEDED" | "MISSING" | "OPTIONAL";
export const CHECKLIST_STATE_LABELS: Record<ChecklistState, string> = { RECEIVED: "Received", NOT_NEEDED: "Not needed", MISSING: "Missing", OPTIONAL: "If a company" };
/** A file answers its item whatever was said about it before. */
export function checklistState(entry: ChecklistEntry, received: readonly string[], notNeeded: readonly string[]): ChecklistState {
  return received.includes(entry.item) ? "RECEIVED" : notNeeded.includes(entry.item) ? "NOT_NEEDED" : entry.stage === null ? "OPTIONAL" : "MISSING";
}

/** The papers still missing for a deal to stand at this stage: its own and those of every stage before it. */
export function missingDocuments(type: DealType, stage: DealStage, received: readonly string[], notNeeded: readonly string[]): DocumentItem[] {
  const stages = STAGES_BY_TYPE[type], reach = stages.indexOf(stage);
  return checklistFor(type).filter(entry => entry.stage !== null && stages.indexOf(entry.stage) <= reach && checklistState(entry, received, notNeeded) === "MISSING").map(entry => entry.item);
}
/** Going back a stage needs no papers. */
export const needsDocumentCheck = (type: DealType, from: DealStage, to: DealStage) => STAGES_BY_TYPE[type].indexOf(to) > STAGES_BY_TYPE[type].indexOf(from);
export const missingMessage = (stage: DealStage, items: readonly DocumentItem[]) =>
  `Missing for ${DEAL_STAGE_LABELS[stage]}: ${items.map(item => DOCUMENT_LABELS[item]).join(", ")}.`;

// --- Files -----------------------------------------------------------------------------------------------------------
export const DOCUMENT_TYPES: Record<string, string> = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
export const MAX_DOCUMENT_BYTES = 20 * 1024 * 1024;
/** Files on one deal, removed ones included until they are deleted for good. The database checks it as well. */
export const MAX_DOCUMENTS = 60;
export const DOCUMENT_REFUSED_CODE = "DOCUMENTS_MISSING";
export const formatFileSize = (bytes: number) => bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;

/** Owners and administrators always; the responsible agent for their own uploads while the deal is open. The database checks the same. */
export const canRemoveDocument = (who: { administers: boolean; responsible: boolean; uid: string }, deal: { open: boolean }, file: { uploadedBy: string }) =>
  who.administers || (who.responsible && deal.open && file.uploadedBy === who.uid);
