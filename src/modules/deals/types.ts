import type { DealEventKind, DealLostReason, DealPartyRole, DealStage, DealStatus, DealType } from "./model";

/** What the deal screens receive. Amounts are fils; there is no commission here (that is phase D2). */
export interface DealCard {
  id: string; reference: string; type: DealType; status: DealStatus; stage: DealStage; stageChangedAt: string; revision: number;
  leadId: string; client: string; property: string; propertyId: string | null; price: number; currency: string; expectedCompletion: string | null;
  agentId: string; agent: string; winRequested: boolean; closedAt: string | null; updatedAt: string;
}
export interface DealMember { id: string; name: string; email: string }
export interface DealsPageData {
  organizationId: string; administers: boolean; members: DealMember[];
  view: "board" | "list"; type: DealType; filters: { type: DealType | ""; status: DealStatus | ""; agent: string; search: string };
  /** Board: open deals and the ones won in the last 30 days. List: one page. */
  deals: DealCard[]; page: number; pageSize: number; total: number; boardFull: boolean;
}
export interface DealParty { id: string; role: DealPartyRole; name: string; company: string | null; phone: string | null; email: string | null }
export interface DealEvent { id: string; kind: DealEventKind; note: string | null; metadata: Record<string, unknown>; createdAt: string; actor: string }
export interface DealDetail extends DealCard {
  propertyText: string | null; propertyStatus: string | null; propertyHeld: boolean; deposit: number | null; notes: string | null;
  lostReason: DealLostReason | null; winRequestedBy: string | null; winRequestedAt: string | null; createdAt: string; createdBy: string;
  lead: { status: string; phone: string | null; email: string | null; canOpen: boolean; canLose: boolean };
  parties: DealParty[]; events: DealEvent[];
}
export interface DealPageData { organizationId: string; administers: boolean; members: DealMember[]; deal: DealDetail }
export interface PropertyChoice { id: string; label: string; detail: string; status: string; price: number | null; offPlan: boolean }
/** The deals card and "Create deal" form on a lead. */
export interface LeadDealsData {
  organizationId: string; administers: boolean; members: DealMember[]; leadId: string; leadName: string; leadStatus: string;
  /** Why a deal cannot be created from this lead, or null when it can. */
  blocked: string | null;
  suggestion: { type: DealType; price: number | null; agentId: string; property: PropertyChoice | null };
  deals: DealCard[];
}
