"use strict";

const { url } = require("../lib/api");
const { lead } = require("../lib/samples");

const inputFields = [
  { key: "fullName", label: "Full name", required: true },
  { key: "email", label: "Email", helpText: "Give an email address, a phone number, or both." },
  { key: "phone", label: "Phone", helpText: "With the country code, for example +971 50 123 4567." },
  { key: "source", label: "Source", helpText: "Where the lead came from, for example the name of the form." },
  { key: "note", label: "Note", type: "text", helpText: "Added to the lead's history." },
  { key: "propertyInterest", label: "Property interest", type: "text" },
  { key: "preferredLocation", label: "Preferred location" },
  { key: "transactionType", label: "Looking to", choices: { BUY: "Buy", RENT: "Rent", INVEST: "Invest" } },
  { key: "propertyType", label: "Property type" },
  { key: "bedrooms", label: "Bedrooms" },
  { key: "budgetMin", label: "Minimum budget (AED)", type: "number" },
  { key: "budgetMax", label: "Maximum budget (AED)", type: "number" },
  { key: "utmSource", label: "UTM source" },
  { key: "utmMedium", label: "UTM medium" },
  { key: "utmCampaign", label: "UTM campaign" },
  { key: "utmContent", label: "UTM content" },
  { key: "utmTerm", label: "UTM term" },
  { key: "uniqueId", label: "Unique ID", helpText: "Optional. The ID of the form response or row this lead comes from. If the Zap runs twice with the same ID and the same details, EstateOS keeps one lead." },
];

module.exports = {
  key: "create_lead",
  noun: "Lead",
  display: { label: "Create Lead", description: "Adds a lead. EstateOS links it to an existing contact and assigns it by your distribution rules." },
  operation: {
    inputFields,
    perform: async (z, bundle) => {
      // Only this form's own fields that have a value: Zapier sends "" for a field left empty.
      const body = Object.fromEntries(inputFields.filter(field => field.key !== "uniqueId").map(field => [field.key, bundle.inputData[field.key]]).filter(([, value]) => value !== undefined && value !== null && value !== ""));
      const id = String(bundle.inputData.uniqueId ?? "").trim();
      // Hashed, so an ID with spaces or of any length is accepted.
      const headers = id ? { "Idempotency-Key": z.hash("sha256", id) } : {};
      return (await z.request({ method: "POST", url: url("/leads"), headers, body })).data.data;
    },
    sample: lead,
  },
};
