"use strict";

const { url } = require("../lib/api");
const samples = require("../lib/samples");

/** Flat and stable for Zapier's field list: when it happened, the status change if any (and a deal's stage change), and the record. */
const present = (message, record) => ({
  id: message.id, happenedAt: message.createdAt,
  previousStatus: message.change ? message.change.previousStatus : null, newStatus: message.change ? message.change.status : null,
  ...(record === "deal" ? { previousStage: (message.change && message.change.previousStage) || null, newStage: (message.change && message.change.stage) || null } : {}),
  [record]: message.data[record],
});

/** One instant trigger: Zapier subscribes when a Zap is switched on and unsubscribes when it is switched off. */
function trigger({ key, event, record, noun, label, description, change }) {
  return {
    key, noun,
    display: { label, description },
    operation: {
      type: "hook",
      performSubscribe: async (z, bundle) => (await z.request({ method: "POST", url: url("/webhooks"), body: { url: bundle.targetUrl, event, name: `Zapier: ${label}` } })).data.data,
      performUnsubscribe: async (z, bundle) => {
        const response = await z.request({ method: "DELETE", url: url(`/webhooks/${bundle.subscribeData.id}`), skipThrowForStatus: true });
        // 404: an administrator already removed it in EstateOS.
        if (response.status >= 400 && response.status !== 404) throw new z.errors.Error("EstateOS did not remove the subscription. Remove it in Settings, Integrations.", "UnsubscribeError", response.status);
        return { id: bundle.subscribeData.id };
      },
      perform: (z, bundle) => [present(bundle.cleanedRequest, record)],
      // Shown while a Zap is being set up: the newest real records, in the same shape.
      performList: async z => (await z.request({ url: url(`/webhooks/samples/${event}`) })).data.data.map(message => present(message, record)),
      sample: present({
        id: "00000000-0000-4000-8000-000000000010", createdAt: "2026-12-26T08:00:00.000Z",
        change: change || null, data: { [record]: { ...samples[record], ...(change ? { status: change.status, ...(change.stage ? { stage: change.stage } : {}) } : {}) } },
      }, record),
    },
  };
}

const list = [
  { key: "new_lead", event: "lead.created", record: "lead", noun: "Lead", label: "New Lead", description: "Triggers when a lead is added, from any source." },
  { key: "lead_status_changed", event: "lead.status_changed", record: "lead", noun: "Lead", label: "Lead Status Changed", description: "Triggers when a lead moves to another status.", change: { previousStatus: "NEW", status: "CONTACTED" } },
  { key: "lead_assigned", event: "lead.assigned", record: "lead", noun: "Lead", label: "Lead Assigned", description: "Triggers when a lead is given to an agent." },
  { key: "new_contact", event: "contact.created", record: "contact", noun: "Contact", label: "New Contact", description: "Triggers when a contact is added." },
  { key: "viewing_scheduled", event: "viewing.scheduled", record: "viewing", noun: "Viewing", label: "Viewing Scheduled", description: "Triggers when a property viewing is booked." },
  { key: "viewing_completed", event: "viewing.completed", record: "viewing", noun: "Viewing", label: "Viewing Completed", description: "Triggers when a property viewing is marked as completed." },
  { key: "listing_status_changed", event: "listing.status_changed", record: "listing", noun: "Listing", label: "Listing Status Changed", description: "Triggers when a listing's status changes.", change: { previousStatus: "DRAFT", status: "PUBLISHED" } },
  { key: "new_deal", event: "deal.created", record: "deal", noun: "Deal", label: "New Deal", description: "Triggers when a deal is created." },
  { key: "deal_stage_changed", event: "deal.stage_changed", record: "deal", noun: "Deal", label: "Deal Stage Changed", description: "Triggers when an open deal moves to another stage.", change: { previousStatus: "OPEN", status: "OPEN", previousStage: "OFFER", stage: "FORM_F_SIGNED" } },
  { key: "deal_won", event: "deal.won", record: "deal", noun: "Deal", label: "Deal Won", description: "Triggers when a deal is marked as won.", change: { previousStatus: "OPEN", status: "WON", previousStage: "NOC_RECEIVED", stage: "TRANSFERRED" } },
  { key: "deal_fell_through", event: "deal.lost", record: "deal", noun: "Deal", label: "Deal Fell Through", description: "Triggers when a deal is closed as fallen through.", change: { previousStatus: "OPEN", status: "LOST", previousStage: "FORM_F_SIGNED", stage: "FORM_F_SIGNED" } },
];

module.exports = Object.fromEntries(list.map(item => [item.key, trigger(item)]));
