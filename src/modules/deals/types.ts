import type { FeePayer, FeeStatus, ShareStatus } from "./commission";
import type { ChecklistEntry, ChecklistState } from "./documents";
import type { DocumentItem } from "./document-items";
import type { DealDue } from "./insights";
import type { DealEventKind, DealLostReason, DealPartyRole, DealStage, DealStatus, DealType } from "./model";

/** What the deal screens receive. Amounts are fils; commission has its own types below. */
export interface DealCard {
  id: string; reference: string; type: DealType; status: DealStatus; stage: DealStage; stageChangedAt: string; revision: number;
  leadId: string; client: string; property: string; propertyId: string | null; price: number; currency: string; expectedCompletion: string | null;
  agentId: string; agent: string; winRequested: boolean; closedAt: string | null; updatedAt: string;
}
export interface DealMember { id: string; name: string; email: string }
export interface DealsPageData {
  organizationId: string; administers: boolean; members: DealMember[];
  view: "board" | "list"; type: DealType; filters: { type: DealType | ""; status: DealStatus | ""; /** List only. */ due: DealDue | ""; agent: string; search: string };
  /** Board: open deals and the ones won in the last 30 days. List: one page. */
  deals: DealCard[]; page: number; pageSize: number; total: number; boardFull: boolean;
}
export interface DealParty { id: string; role: DealPartyRole; name: string; company: string | null; phone: string | null; email: string | null }
export interface DealEvent { id: string; kind: DealEventKind; note: string | null; metadata: Record<string, unknown>; createdAt: string; actor: string }
export interface DealDetail extends DealCard {
  propertyText: string | null; propertyStatus: string | null; propertyHeld: boolean; deposit: number | null; notes: string | null;
  lostReason: DealLostReason | null; winRequestedBy: string | null; winRequestedAt: string | null; createdAt: string; createdBy: string;
  /** False for a member who sees the deal only because they have a share in it. */
  canEdit: boolean;
  lead: { status: string; phone: string | null; email: string | null; canOpen: boolean; canLose: boolean };
  parties: DealParty[]; events: DealEvent[];
}
export interface DealPageData { organizationId: string; administers: boolean; members: DealMember[]; deal: DealDetail; commission: DealCommission; documents: DealDocuments }
export interface PropertyChoice { id: string; label: string; detail: string; status: string; price: number | null; offPlan: boolean }
/** The deals card and "Create deal" form on a lead. */
export interface LeadDealsData {
  organizationId: string; administers: boolean; members: DealMember[]; leadId: string; leadName: string; leadStatus: string;
  /** Why a deal cannot be created from this lead, or null when it can. */
  blocked: string | null;
  suggestion: { type: DealType; price: number | null; agentId: string; property: PropertyChoice | null };
  deals: DealCard[];
}

// --- Documents (D3). Files go to the responsible agent, owners and administrators; others on the deal see the checklist only. ---
export interface DealFile { id: string; item: DocumentItem; label: string | null; identity: boolean; name: string; contentType: string; size: number; uploadedBy: string; uploadedAt: string; canRemove: boolean }
export interface ChecklistRow extends ChecklistEntry { state: ChecklistState; reason: string | null; markedBy: string | null; files: DealFile[] }
export interface DealDocuments {
  /** False for a colleague with only a share: every list of files is then empty. */
  canOpen: boolean;
  items: ChecklistRow[]; others: DealFile[]; removed: DealFile[];
  /** Uploads or deletions that stopped halfway; owners and administrators only. */
  unfinished: DealFile[];
}

// --- Commission (D2). Fees go to owners and administrators only; an agent gets OwnShare and nothing more. -----------------
export interface FeeShare { id: string; membershipId: string; name: string; bps: number; amount: number; status: ShareStatus; paidOn: string | null }
export interface Fee {
  id: string; payer: FeePayer; rateBps: number | null; base: number; amount: number; vatBps: number; vat: number; partnerName: string | null; partnerBps: number; partner: number;
  agents: number; agency: number; status: FeeStatus; invoiceReference: string | null; invoicedOn: string | null; receivedOn: string | null; revision: number; shares: FeeShare[];
}
export interface OwnShare { id: string; amount: number; status: ShareStatus; paidOn: string | null }
export interface FeeChange { id: string; text: string; reason: string | null; actor: string; createdAt: string }
export type DealCommission =
  | { view: "ALL"; fees: Fee[]; vatBps: number; usual: Record<string, number>; changes: FeeChange[] }
  | { view: "OWN"; shares: OwnShare[] };

export interface FinanceDeal { dealId: string; reference: string; type: DealType; dealStatus: DealStatus; client: string; property: string }
export interface FinanceFilters { status: string; agent: string; from: string; to: string }
export interface MoneyTotal { status: string; count: number; amount: number; vat: number; agents: number; agency: number }
export type FinancePageData = { organizationId: string; filters: FinanceFilters; page: number; pageSize: number; total: number } & (
  | { view: "ALL"; members: DealMember[]; fees: (Fee & FinanceDeal)[]; totals: MoneyTotal[]; dueToAgents: number }
  | { view: "OWN"; shares: (OwnShare & FinanceDeal)[]; totals: { status: ShareStatus; count: number; amount: number }[] });
export interface CommissionSetup { organizationId: string; vatRegistered: boolean; members: (DealMember & { role: string; usualBps: number | null })[] }
