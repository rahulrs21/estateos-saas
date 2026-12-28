"use strict";

const { url } = require("../lib/api");
const { lead } = require("../lib/samples");

module.exports = {
  key: "add_note",
  noun: "Note",
  display: { label: "Add Note to Lead", description: "Adds a note to a lead's history." },
  operation: {
    inputFields: [
      { key: "leadId", label: "Lead ID", required: true, search: "find_lead.id", helpText: "The ID from a lead trigger, or from the Find Lead step." },
      { key: "note", label: "Note", type: "text", required: true },
    ],
    perform: async (z, bundle) => (await z.request({ method: "POST", url: url(`/leads/${encodeURIComponent(bundle.inputData.leadId)}/notes`), body: { note: bundle.inputData.note } })).data.data,
    sample: { leadId: lead.id, added: true },
  },
};
