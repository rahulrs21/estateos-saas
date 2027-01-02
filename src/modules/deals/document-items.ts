/** The papers a deal can hold, with their names. On its own so the deal's history (model.ts) can name them too. */
export const DOCUMENT_ITEMS = [
  "BUYER_ID", "SELLER_ID", "TENANT_ID", "LANDLORD_ID", "BOOKING_FORM", "BOOKING_RECEIPT", "SPA", "OQOOD", "FORM_A", "FORM_B", "TITLE_DEED", "FORM_F", "DEPOSIT_PROOF",
  "NOC", "NEW_TITLE_DEED", "TENANCY_CONTRACT", "CHEQUE_COPIES", "EJARI", "TRADE_LICENCE", "OWNER_IDS", "OTHER",
] as const;
export type DocumentItem = (typeof DOCUMENT_ITEMS)[number];
export const DOCUMENT_LABELS: Record<DocumentItem, string> = {
  BUYER_ID: "Buyer's ID", SELLER_ID: "Seller's ID", TENANT_ID: "Tenant's ID", LANDLORD_ID: "Landlord's ID", BOOKING_FORM: "Booking form", BOOKING_RECEIPT: "Booking payment receipt",
  SPA: "Sale and purchase agreement (SPA)", OQOOD: "Oqood certificate", FORM_A: "Form A", FORM_B: "Form B", TITLE_DEED: "Title deed", FORM_F: "Form F", DEPOSIT_PROOF: "Deposit receipt or cheque copy",
  NOC: "Developer NOC", NEW_TITLE_DEED: "New title deed", TENANCY_CONTRACT: "Tenancy contract", CHEQUE_COPIES: "Deposit and rent cheque copies", EJARI: "Ejari certificate",
  TRADE_LICENCE: "Trade licence", OWNER_IDS: "Beneficial owners' IDs", OTHER: "Other document",
};
