"use strict";

// Invented records in the exact shape of docs/PUBLIC_API.md. tests/integrations.test.ts compares them with the API.
const agent = { name: "Example Agent", email: "agent@example.com" };
const at = "2026-12-26T08:00:00.000000Z";

const lead = {
  id: "00000000-0000-4000-8000-000000000001", fullName: "Example Buyer", email: "buyer@example.com", phone: "+971500000000", status: "NEW", priority: "MEDIUM",
  transactionType: "BUY", propertyType: "Apartment", propertyInterest: "Two-bedroom with a sea view", preferredLocation: "Dubai Marina",
  bedrooms: "2", budgetMin: 1500000, budgetMax: 2200000, currency: "AED",
  source: "Connected apps (API)", channel: "API", campaign: null, branch: null, agent, contactId: "00000000-0000-4000-8000-000000000002",
  archived: false, url: "https://estateos.example.com/leads/00000000-0000-4000-8000-000000000001", createdAt: at, updatedAt: at,
};
const contact = {
  id: "00000000-0000-4000-8000-000000000002", fullName: "Example Buyer", email: "buyer@example.com", phone: "+971500000000", alternatePhone: null,
  preferredLanguage: "English", url: "https://estateos.example.com/contacts/00000000-0000-4000-8000-000000000002", createdAt: at, updatedAt: at,
};
const listing = {
  id: "00000000-0000-4000-8000-000000000003", reference: "LST-1", title: "Two-bedroom apartment in Dubai Marina", description: null, purpose: "SALE", marketType: "SECONDARY",
  status: "PUBLISHED", price: 2100000, currency: "AED", rentalPeriod: null, permitNumber: null,
  property: { id: "00000000-0000-4000-8000-000000000004", reference: "PR-1", type: "APARTMENT", bedrooms: 2, bathrooms: 3, builtUpArea: 1250, areaUnit: "SQFT", emirate: "DUBAI", community: "Dubai Marina", project: null },
  agent, archived: false, url: "https://estateos.example.com/listings/00000000-0000-4000-8000-000000000003", createdAt: at, updatedAt: at,
};
const viewing = {
  id: "00000000-0000-4000-8000-000000000005", status: "SCHEDULED", scheduledAt: "2026-12-28T12:00:00.000000Z", customerConfirmation: "PENDING", outcome: null,
  lead: { id: lead.id, fullName: lead.fullName, email: lead.email, phone: lead.phone, url: lead.url },
  property: { id: listing.property.id, reference: "PR-1", community: "Dubai Marina" }, agent, createdAt: at,
};

const deal = {
  id: "00000000-0000-4000-8000-000000000006", reference: "D-00000000", type: "READY_SALE", status: "OPEN", stage: "OFFER", price: 2000000, currency: "AED", expectedCompletion: "2027-02-15", lostReason: null,
  client: { leadId: lead.id, fullName: lead.fullName }, property: { id: listing.property.id, reference: "PR-1", description: null },
  agent, url: "https://estateos.example.com/deals/00000000-0000-4000-8000-000000000006", closedAt: null, createdAt: at, updatedAt: at,
};

module.exports = { contact, deal, lead, listing, viewing };
