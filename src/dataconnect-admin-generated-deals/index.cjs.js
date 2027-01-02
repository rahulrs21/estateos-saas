const { validateAdminArgs } = require('firebase-admin/data-connect');

const ActivityKind = {
  ORGANIZATION_CREATED: "ORGANIZATION_CREATED",
  ORGANIZATION_SWITCHED: "ORGANIZATION_SWITCHED",
  ORGANIZATION_UPDATED: "ORGANIZATION_UPDATED",
  BRANCH_CREATED: "BRANCH_CREATED",
  MEMBERSHIP_INVITED: "MEMBERSHIP_INVITED",
  INVITATION_ACCEPTED: "INVITATION_ACCEPTED",
  MEMBERSHIP_APPROVED: "MEMBERSHIP_APPROVED",
  MEMBERSHIP_SUSPENDED: "MEMBERSHIP_SUSPENDED",
  MEMBERSHIP_REVOKED: "MEMBERSHIP_REVOKED",
  MEMBERSHIP_REMOVED: "MEMBERSHIP_REMOVED",
  MEMBERSHIP_ROLE_CHANGED: "MEMBERSHIP_ROLE_CHANGED",
  INVITATION_REVOKED: "INVITATION_REVOKED",
  INVITATION_REISSUED: "INVITATION_REISSUED",
  INVITATION_DELIVERY_PREVIEW: "INVITATION_DELIVERY_PREVIEW",
  INVITATION_DELIVERY_ACCEPTED: "INVITATION_DELIVERY_ACCEPTED",
  INVITATION_DELIVERY_FAILED: "INVITATION_DELIVERY_FAILED",
  LEAD_CREATED: "LEAD_CREATED",
  LEAD_UPDATED: "LEAD_UPDATED",
  LEAD_DISTRIBUTION_RULE_UPDATED: "LEAD_DISTRIBUTION_RULE_UPDATED",
  AGENT_AVAILABILITY_UPDATED: "AGENT_AVAILABILITY_UPDATED",
  LEAD_NOTE_ADDED: "LEAD_NOTE_ADDED",
  LEAD_STATUS_CHANGED: "LEAD_STATUS_CHANGED",
  LEAD_ASSIGNED: "LEAD_ASSIGNED",
  FOLLOW_UP_SCHEDULED: "FOLLOW_UP_SCHEDULED",
  FOLLOW_UP_COMPLETED: "FOLLOW_UP_COMPLETED",
  CONTACT_CREATED: "CONTACT_CREATED",
  CONTACT_UPDATED: "CONTACT_UPDATED",
  PIPELINE_INITIALIZED: "PIPELINE_INITIALIZED",
  LEAD_ARCHIVED: "LEAD_ARCHIVED",
  LEAD_FORM_CREATED: "LEAD_FORM_CREATED",
  LEAD_FORM_UPDATED: "LEAD_FORM_UPDATED",
  WEBSITE_LEAD_CAPTURED: "WEBSITE_LEAD_CAPTURED",
  DEVELOPER_CREATED: "DEVELOPER_CREATED",
  DEVELOPER_UPDATED: "DEVELOPER_UPDATED",
  DEVELOPER_ARCHIVED: "DEVELOPER_ARCHIVED",
  PROJECT_CREATED: "PROJECT_CREATED",
  PROJECT_UPDATED: "PROJECT_UPDATED",
  PROJECT_ARCHIVED: "PROJECT_ARCHIVED",
  BUILDING_CREATED: "BUILDING_CREATED",
  BUILDING_UPDATED: "BUILDING_UPDATED",
  BUILDING_ARCHIVED: "BUILDING_ARCHIVED",
  PROPERTY_CREATED: "PROPERTY_CREATED",
  PROPERTY_UPDATED: "PROPERTY_UPDATED",
  PROPERTY_ARCHIVED: "PROPERTY_ARCHIVED",
  PROPERTY_LISTING_CREATED: "PROPERTY_LISTING_CREATED",
  PROPERTY_LISTING_UPDATED: "PROPERTY_LISTING_UPDATED",
  PROPERTY_LISTING_ARCHIVED: "PROPERTY_LISTING_ARCHIVED",
  FLOOR_PLAN_CREATED: "FLOOR_PLAN_CREATED",
  FLOOR_PLAN_UPDATED: "FLOOR_PLAN_UPDATED",
  FLOOR_PLAN_ARCHIVED: "FLOOR_PLAN_ARCHIVED",
  PAYMENT_PLAN_CREATED: "PAYMENT_PLAN_CREATED",
  PAYMENT_PLAN_UPDATED: "PAYMENT_PLAN_UPDATED",
  PAYMENT_PLAN_ARCHIVED: "PAYMENT_PLAN_ARCHIVED",
  PROPERTY_AMENITY_CHANGED: "PROPERTY_AMENITY_CHANGED",
  PROPERTY_FEATURE_CREATED: "PROPERTY_FEATURE_CREATED",
  PROPERTY_FEATURE_UPDATED: "PROPERTY_FEATURE_UPDATED",
  PROPERTY_FEATURE_ARCHIVED: "PROPERTY_FEATURE_ARCHIVED",
  LEAD_PROPERTY_INTEREST_CHANGED: "LEAD_PROPERTY_INTEREST_CHANGED",
  LEAD_PRIMARY_INTEREST_CHANGED: "LEAD_PRIMARY_INTEREST_CHANGED",
  LEAD_PROPERTY_VIEWING_SCHEDULED: "LEAD_PROPERTY_VIEWING_SCHEDULED",
  LEAD_PROPERTY_VIEWING_UPDATED: "LEAD_PROPERTY_VIEWING_UPDATED",
  LEAD_VIEWING_REQUEST_CHANGED: "LEAD_VIEWING_REQUEST_CHANGED",
  PORTAL_CONNECTION_UPDATED: "PORTAL_CONNECTION_UPDATED",
  PORTAL_FIELD_MAPPING_CHANGED: "PORTAL_FIELD_MAPPING_CHANGED",
  LISTING_PUBLICATION_VALIDATED: "LISTING_PUBLICATION_VALIDATED",
  FEED_GENERATION_RECORDED: "FEED_GENERATION_RECORDED",
  AI_CONVERSATION_DELETED: "AI_CONVERSATION_DELETED",
  AI_CONTENT_DRAFT_CREATED: "AI_CONTENT_DRAFT_CREATED",
  AI_CONTENT_DRAFT_STATUS_CHANGED: "AI_CONTENT_DRAFT_STATUS_CHANGED",
  AI_CONTENT_DRAFT_DELETED: "AI_CONTENT_DRAFT_DELETED",
  AI_CONTENT_TEMPLATE_CHANGED: "AI_CONTENT_TEMPLATE_CHANGED",
  AI_BRAND_PROFILE_UPDATED: "AI_BRAND_PROFILE_UPDATED",
  LEAD_QUALIFICATION_UPDATED: "LEAD_QUALIFICATION_UPDATED",
  AI_LEAD_PRIORITY_REVIEWED: "AI_LEAD_PRIORITY_REVIEWED",
  WEBSITE_UPDATED: "WEBSITE_UPDATED",
  WEBSITE_PAGE_CREATED: "WEBSITE_PAGE_CREATED",
  WEBSITE_PAGE_STATUS_CHANGED: "WEBSITE_PAGE_STATUS_CHANGED",
  WEBSITE_PAGE_PUBLISHED: "WEBSITE_PAGE_PUBLISHED",
  WEBSITE_PAGE_UNPUBLISHED: "WEBSITE_PAGE_UNPUBLISHED",
  WEBSITE_PAGE_FORM_CHANGED: "WEBSITE_PAGE_FORM_CHANGED",
  WEBSITE_PAGE_ARCHIVED: "WEBSITE_PAGE_ARCHIVED",
  WEBSITE_ENQUIRY_RECOVERED: "WEBSITE_ENQUIRY_RECOVERED",
  WEBSITE_ENQUIRY_DISMISSED: "WEBSITE_ENQUIRY_DISMISSED",
  WEBSITE_AGENT_CARD_UPDATED: "WEBSITE_AGENT_CARD_UPDATED",
  WEBSITE_MEDIA_UPLOADED: "WEBSITE_MEDIA_UPLOADED",
  WEBSITE_MEDIA_UPDATED: "WEBSITE_MEDIA_UPDATED",
  WEBSITE_MEDIA_ARCHIVED: "WEBSITE_MEDIA_ARCHIVED",
  WEBSITE_SECTION_TEMPLATE_SAVED: "WEBSITE_SECTION_TEMPLATE_SAVED",
  WEBSITE_SECTION_TEMPLATE_DELETED: "WEBSITE_SECTION_TEMPLATE_DELETED",
  AUTOMATION_WORKFLOW_CHANGED: "AUTOMATION_WORKFLOW_CHANGED",
  AUTOMATION_EXECUTION_CHANGED: "AUTOMATION_EXECUTION_CHANGED",
  AUTOMATION_APPROVAL_CHANGED: "AUTOMATION_APPROVAL_CHANGED",
  WORK_TASK_CHANGED: "WORK_TASK_CHANGED",
  CALL_LOGGED: "CALL_LOGGED",
  CALL_UPDATED: "CALL_UPDATED",
  COMMUNICATION_SETTINGS_UPDATED: "COMMUNICATION_SETTINGS_UPDATED",
  COMMUNICATION_SUPPRESSION_CHANGED: "COMMUNICATION_SUPPRESSION_CHANGED",
  COMMUNICATION_PROVIDER_CHANGED: "COMMUNICATION_PROVIDER_CHANGED",
  PHONE_LINE_CHANGED: "PHONE_LINE_CHANGED",
  LIVE_CALLING_ATTESTATION_CHANGED: "LIVE_CALLING_ATTESTATION_CHANGED",
  CALL_STARTED: "CALL_STARTED",
  CALL_CONSENT_CHANGED: "CALL_CONSENT_CHANGED",
  CALL_RECORDING_CHANGED: "CALL_RECORDING_CHANGED",
  CALL_TRANSCRIPT_CHANGED: "CALL_TRANSCRIPT_CHANGED",
  CALL_MEDIA_ACCESSED: "CALL_MEDIA_ACCESSED",
  CALL_AI_SUMMARY_CHANGED: "CALL_AI_SUMMARY_CHANGED",
  VOICE_ASSISTANT_UPDATED: "VOICE_ASSISTANT_UPDATED",
  VOICE_ASSISTANT_TEST_STARTED: "VOICE_ASSISTANT_TEST_STARTED",
  MEETING_SCHEDULED: "MEETING_SCHEDULED",
  MEETING_UPDATED: "MEETING_UPDATED",
  MEETING_COMPLETED: "MEETING_COMPLETED",
  MEETING_SUMMARY_CHANGED: "MEETING_SUMMARY_CHANGED",
  COMMUNICATION_SIMULATION_CHANGED: "COMMUNICATION_SIMULATION_CHANGED",
  INBOX_CONVERSATION_CHANGED: "INBOX_CONVERSATION_CHANGED",
  INBOX_ASSIGNED: "INBOX_ASSIGNED",
  INBOX_NOTE_ADDED: "INBOX_NOTE_ADDED",
  INBOX_LINKED: "INBOX_LINKED",
  CHANNEL_CONNECTION_CHANGED: "CHANNEL_CONNECTION_CHANGED",
  INBOX_OUTBOUND_CHANGED: "INBOX_OUTBOUND_CHANGED",
  INBOX_SETTINGS_UPDATED: "INBOX_SETTINGS_UPDATED",
  INBOX_ATTACHMENT_ACCESSED: "INBOX_ATTACHMENT_ACCESSED",
  INBOX_AI_GENERATED: "INBOX_AI_GENERATED",
  AD_LEAD_CAPTURED: "AD_LEAD_CAPTURED",
  META_LEAD_PAGE_CONNECTED: "META_LEAD_PAGE_CONNECTED",
  META_LEAD_PAGE_DISCONNECTED: "META_LEAD_PAGE_DISCONNECTED",
  META_LEAD_FORM_UPDATED: "META_LEAD_FORM_UPDATED",
  LEAD_SOURCES_FILLED: "LEAD_SOURCES_FILLED",
  CAMPAIGN_CHANGED: "CAMPAIGN_CHANGED",
  CAMPAIGN_SPEND_CHANGED: "CAMPAIGN_SPEND_CHANGED",
  META_AD_ACCOUNT_CONNECTED: "META_AD_ACCOUNT_CONNECTED",
  META_AD_ACCOUNT_DISCONNECTED: "META_AD_ACCOUNT_DISCONNECTED",
  AD_PLATFORM_ACCOUNT_CONNECTED: "AD_PLATFORM_ACCOUNT_CONNECTED",
  AD_PLATFORM_ACCOUNT_DISCONNECTED: "AD_PLATFORM_ACCOUNT_DISCONNECTED",
  LEAD_RESPONSE_MARKED: "LEAD_RESPONSE_MARKED",
  AI_CALL_SETTINGS_UPDATED: "AI_CALL_SETTINGS_UPDATED",
  AI_CALL_STARTED: "AI_CALL_STARTED",
  AI_CALL_COMPLETED: "AI_CALL_COMPLETED",
  AI_CALL_SKIPPED: "AI_CALL_SKIPPED",
  LEAD_REQUIREMENT_SUGGESTION_DECIDED: "LEAD_REQUIREMENT_SUGGESTION_DECIDED",
  VIDEO_CALL_CREATED: "VIDEO_CALL_CREATED",
  VIDEO_CALL_STARTED: "VIDEO_CALL_STARTED",
  VIDEO_CALL_ENDED: "VIDEO_CALL_ENDED",
  VIDEO_CALL_UPDATED: "VIDEO_CALL_UPDATED",
  VIDEO_CALL_GUEST_DECIDED: "VIDEO_CALL_GUEST_DECIDED",
  API_KEY_CREATED: "API_KEY_CREATED",
  API_KEY_REVOKED: "API_KEY_REVOKED",
  API_LEAD_CAPTURED: "API_LEAD_CAPTURED",
  WEBHOOK_ENDPOINT_CHANGED: "WEBHOOK_ENDPOINT_CHANGED",
  CONTACT_MARKETING_CONSENT_CHANGED: "CONTACT_MARKETING_CONSENT_CHANGED",
  MAILCHIMP_CHANGED: "MAILCHIMP_CHANGED",
  DEAL_CREATED: "DEAL_CREATED",
  DEAL_UPDATED: "DEAL_UPDATED",
  DEAL_STAGE_CHANGED: "DEAL_STAGE_CHANGED",
  DEAL_WON: "DEAL_WON",
  DEAL_LOST: "DEAL_LOST",
  DEAL_REOPENED: "DEAL_REOPENED",
  DEAL_FEE_CHANGED: "DEAL_FEE_CHANGED",
  COMMISSION_SETTINGS_CHANGED: "COMMISSION_SETTINGS_CHANGED",
  DEAL_DOCUMENT_CHANGED: "DEAL_DOCUMENT_CHANGED",
  DEAL_DOCUMENT_OPENED: "DEAL_DOCUMENT_OPENED",
}
exports.ActivityKind = ActivityKind;

const DealDocumentStatus = {
  PENDING: "PENDING",
  ACTIVE: "ACTIVE",
  REMOVED: "REMOVED",
  DELETING: "DELETING",
  DELETED: "DELETED",
}
exports.DealDocumentStatus = DealDocumentStatus;

const DealEventKind = {
  CREATED: "CREATED",
  TERMS_CHANGED: "TERMS_CHANGED",
  STAGE_CHANGED: "STAGE_CHANGED",
  WIN_REQUESTED: "WIN_REQUESTED",
  WIN_DECLINED: "WIN_DECLINED",
  WON: "WON",
  LOST: "LOST",
  REOPENED: "REOPENED",
  AGENT_CHANGED: "AGENT_CHANGED",
  PARTY_ADDED: "PARTY_ADDED",
  PARTY_REMOVED: "PARTY_REMOVED",
  NOTE: "NOTE",
  DOCUMENT_ADDED: "DOCUMENT_ADDED",
  DOCUMENT_REMOVED: "DOCUMENT_REMOVED",
  DOCUMENT_RESTORED: "DOCUMENT_RESTORED",
  DOCUMENT_DELETED: "DOCUMENT_DELETED",
  CHECKLIST_CHANGED: "CHECKLIST_CHANGED",
}
exports.DealEventKind = DealEventKind;

const DealFeePayer = {
  BUYER: "BUYER",
  SELLER: "SELLER",
  LANDLORD: "LANDLORD",
  TENANT: "TENANT",
  DEVELOPER: "DEVELOPER",
}
exports.DealFeePayer = DealFeePayer;

const DealFeeStatus = {
  EXPECTED: "EXPECTED",
  INVOICED: "INVOICED",
  RECEIVED: "RECEIVED",
}
exports.DealFeeStatus = DealFeeStatus;

const DealPartyRole = {
  BUYER: "BUYER",
  SELLER: "SELLER",
  LANDLORD: "LANDLORD",
  TENANT: "TENANT",
  PARTNER_BROKER: "PARTNER_BROKER",
  DEVELOPER: "DEVELOPER",
  OTHER: "OTHER",
}
exports.DealPartyRole = DealPartyRole;

const DealShareStatus = {
  NOT_DUE: "NOT_DUE",
  DUE: "DUE",
  PAID: "PAID",
}
exports.DealShareStatus = DealShareStatus;

const DealStage = {
  OFFER: "OFFER",
  RESERVED: "RESERVED",
  SPA_SIGNED: "SPA_SIGNED",
  OQOOD_REGISTERED: "OQOOD_REGISTERED",
  FORM_F_SIGNED: "FORM_F_SIGNED",
  NOC_RECEIVED: "NOC_RECEIVED",
  TRANSFERRED: "TRANSFERRED",
  CONTRACT_SIGNED: "CONTRACT_SIGNED",
  EJARI_REGISTERED: "EJARI_REGISTERED",
}
exports.DealStage = DealStage;

const DealStatus = {
  OPEN: "OPEN",
  WON: "WON",
  LOST: "LOST",
}
exports.DealStatus = DealStatus;

const DealType = {
  OFF_PLAN_SALE: "OFF_PLAN_SALE",
  READY_SALE: "READY_SALE",
  RENTAL: "RENTAL",
}
exports.DealType = DealType;

const InventoryStatus = {
  DRAFT: "DRAFT",
  AVAILABLE: "AVAILABLE",
  RESERVED: "RESERVED",
  SOLD: "SOLD",
  RENTED: "RENTED",
  INACTIVE: "INACTIVE",
}
exports.InventoryStatus = InventoryStatus;

const LeadStatus = {
  NEW: "NEW",
  CONTACTED: "CONTACTED",
  QUALIFIED: "QUALIFIED",
  LOST: "LOST",
  CONVERTED: "CONVERTED",
  VIEWING_SCHEDULED: "VIEWING_SCHEDULED",
  VIEWING_COMPLETED: "VIEWING_COMPLETED",
  NEGOTIATION: "NEGOTIATION",
  WON: "WON",
}
exports.LeadStatus = LeadStatus;

const ListingStatus = {
  DRAFT: "DRAFT",
  PENDING_REVIEW: "PENDING_REVIEW",
  APPROVED: "APPROVED",
  ACTIVE: "ACTIVE",
  PAUSED: "PAUSED",
  CLOSED: "CLOSED",
  ARCHIVED: "ARCHIVED",
  UNDER_OFFER: "UNDER_OFFER",
  SOLD: "SOLD",
  RENTED: "RENTED",
  WITHDRAWN: "WITHDRAWN",
  EXPIRED: "EXPIRED",
}
exports.ListingStatus = ListingStatus;

const MarketType = {
  OFF_PLAN: "OFF_PLAN",
  SECONDARY: "SECONDARY",
}
exports.MarketType = MarketType;

const MembershipRole = {
  OWNER: "OWNER",
  ADMIN: "ADMIN",
  MANAGER: "MANAGER",
  AGENT: "AGENT",
}
exports.MembershipRole = MembershipRole;

const TransactionType = {
  BUY: "BUY",
  RENT: "RENT",
  INVEST: "INVEST",
}
exports.TransactionType = TransactionType;

const connectorConfig = {
  connector: 'deals',
  serviceId: 'estateos',
  location: 'us-east4'
};
exports.connectorConfig = connectorConfig;

function dealFees(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeQuery('DealFees', inputVars, inputOpts);
}
exports.dealFees = dealFees;

function myDealShares(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeQuery('MyDealShares', inputVars, inputOpts);
}
exports.myDealShares = myDealShares;

function financeFees(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeQuery('FinanceFees', inputVars, inputOpts);
}
exports.financeFees = financeFees;

function financeTotals(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeQuery('FinanceTotals', inputVars, inputOpts);
}
exports.financeTotals = financeTotals;

function myShares(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeQuery('MyShares', inputVars, inputOpts);
}
exports.myShares = myShares;

function commissionSetup(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeQuery('CommissionSetup', inputVars, inputOpts);
}
exports.commissionSetup = commissionSetup;

function saveCommissionSettings(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeMutation('SaveCommissionSettings', inputVars, inputOpts);
}
exports.saveCommissionSettings = saveCommissionSettings;

function saveAgentCommission(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeMutation('SaveAgentCommission', inputVars, inputOpts);
}
exports.saveAgentCommission = saveAgentCommission;

function createDealFee(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeMutation('CreateDealFee', inputVars, inputOpts);
}
exports.createDealFee = createDealFee;

function updateDealFee(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeMutation('UpdateDealFee', inputVars, inputOpts);
}
exports.updateDealFee = updateDealFee;

function removeDealFee(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeMutation('RemoveDealFee', inputVars, inputOpts);
}
exports.removeDealFee = removeDealFee;

function setDealFeeStatus(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeMutation('SetDealFeeStatus', inputVars, inputOpts);
}
exports.setDealFeeStatus = setDealFeeStatus;

function setDealShareStatus(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeMutation('SetDealShareStatus', inputVars, inputOpts);
}
exports.setDealShareStatus = setDealShareStatus;

function dealBoard(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeQuery('DealBoard', inputVars, inputOpts);
}
exports.dealBoard = dealBoard;

function listDeals(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeQuery('ListDeals', inputVars, inputOpts);
}
exports.listDeals = listDeals;

function dealAgents(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeQuery('DealAgents', inputVars, inputOpts);
}
exports.dealAgents = dealAgents;

function getDeal(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeQuery('GetDeal', inputVars, inputOpts);
}
exports.getDeal = getDeal;

function leadDeals(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeQuery('LeadDeals', inputVars, inputOpts);
}
exports.leadDeals = leadDeals;

function propertyDeals(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeQuery('PropertyDeals', inputVars, inputOpts);
}
exports.propertyDeals = propertyDeals;

function dealPropertyChoices(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeQuery('DealPropertyChoices', inputVars, inputOpts);
}
exports.dealPropertyChoices = dealPropertyChoices;

function createDeal(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeMutation('CreateDeal', inputVars, inputOpts);
}
exports.createDeal = createDeal;

function updateDealTerms(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeMutation('UpdateDealTerms', inputVars, inputOpts);
}
exports.updateDealTerms = updateDealTerms;

function moveDeal(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeMutation('MoveDeal', inputVars, inputOpts);
}
exports.moveDeal = moveDeal;

function requestDealWin(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeMutation('RequestDealWin', inputVars, inputOpts);
}
exports.requestDealWin = requestDealWin;

function declineDealWin(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeMutation('DeclineDealWin', inputVars, inputOpts);
}
exports.declineDealWin = declineDealWin;

function changeDealAgent(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeMutation('ChangeDealAgent', inputVars, inputOpts);
}
exports.changeDealAgent = changeDealAgent;

function addDealParty(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeMutation('AddDealParty', inputVars, inputOpts);
}
exports.addDealParty = addDealParty;

function removeDealParty(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeMutation('RemoveDealParty', inputVars, inputOpts);
}
exports.removeDealParty = removeDealParty;

function addDealNote(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeMutation('AddDealNote', inputVars, inputOpts);
}
exports.addDealNote = addDealNote;

function dealChecklist(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeQuery('DealChecklist', inputVars, inputOpts);
}
exports.dealChecklist = dealChecklist;

function dealDocuments(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeQuery('DealDocuments', inputVars, inputOpts);
}
exports.dealDocuments = dealDocuments;

function getDealDocument(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeQuery('GetDealDocument', inputVars, inputOpts);
}
exports.getDealDocument = getDealDocument;

function createDealDocument(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeMutation('CreateDealDocument', inputVars, inputOpts);
}
exports.createDealDocument = createDealDocument;

function activateDealDocument(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeMutation('ActivateDealDocument', inputVars, inputOpts);
}
exports.activateDealDocument = activateDealDocument;

function discardDealDocument(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeMutation('DiscardDealDocument', inputVars, inputOpts);
}
exports.discardDealDocument = discardDealDocument;

function recordDealDocumentOpened(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeMutation('RecordDealDocumentOpened', inputVars, inputOpts);
}
exports.recordDealDocumentOpened = recordDealDocumentOpened;

function removeDealDocument(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeMutation('RemoveDealDocument', inputVars, inputOpts);
}
exports.removeDealDocument = removeDealDocument;

function restoreDealDocument(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeMutation('RestoreDealDocument', inputVars, inputOpts);
}
exports.restoreDealDocument = restoreDealDocument;

function startDealDocumentDeletion(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeMutation('StartDealDocumentDeletion', inputVars, inputOpts);
}
exports.startDealDocumentDeletion = startDealDocumentDeletion;

function finishDealDocumentDeletion(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeMutation('FinishDealDocumentDeletion', inputVars, inputOpts);
}
exports.finishDealDocumentDeletion = finishDealDocumentDeletion;

function markDealDocumentNotNeeded(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeMutation('MarkDealDocumentNotNeeded', inputVars, inputOpts);
}
exports.markDealDocumentNotNeeded = markDealDocumentNotNeeded;

function markDealDocumentNeeded(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeMutation('MarkDealDocumentNeeded', inputVars, inputOpts);
}
exports.markDealDocumentNeeded = markDealDocumentNeeded;

function dealSummary(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeQuery('DealSummary', inputVars, inputOpts);
}
exports.dealSummary = dealSummary;

function dealReport(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeQuery('DealReport', inputVars, inputOpts);
}
exports.dealReport = dealReport;

function dealReportCommission(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeQuery('DealReportCommission', inputVars, inputOpts);
}
exports.dealReportCommission = dealReportCommission;

function campaignDeals(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeQuery('CampaignDeals', inputVars, inputOpts);
}
exports.campaignDeals = campaignDeals;

