/**
 * Lead vocabulary and formatting shared with the mobile app. These re-export the web's own
 * files so both apps always agree; scripts/check-shared-purity.mjs keeps them free of
 * framework, server and browser code.
 */
export * from "../../../src/modules/leads/types";
export * from "../../../src/modules/leads/format-date";
export * from "../../../src/modules/leads/presentation";
export { LEAD_CHANNELS, LEAD_CHANNEL_LABELS, type LeadChannel } from "../../../src/modules/lead-capture/attribution";
export * from "../../../src/modules/leads/status";
export * from "../../../src/modules/leads/stage-options";
export { normalizePhone } from "../../../src/modules/leads/normalization";
export { canonicalUuid } from "../../../src/modules/organizations/server/identifiers";
export { createFollowUpSchema } from "../../../src/modules/leads/crm-validation";
export { leadAssignmentInputSchema } from "../../../src/modules/leads/validation";
export * from "../../../src/modules/leads/assignment";
