const { validateAdminArgs } = require('firebase-admin/data-connect');

const AdPlatform = {
  GOOGLE: "GOOGLE",
  TIKTOK: "TIKTOK",
}
exports.AdPlatform = AdPlatform;

const AdPlatformAccountStatus = {
  CONNECTED: "CONNECTED",
  NEEDS_RECONNECT: "NEEDS_RECONNECT",
}
exports.AdPlatformAccountStatus = AdPlatformAccountStatus;

const ChannelConnectionStatus = {
  NOT_CONFIGURED: "NOT_CONFIGURED",
  CONFIGURED: "CONFIGURED",
  VERIFIED: "VERIFIED",
  DISABLED: "DISABLED",
  ERROR: "ERROR",
}
exports.ChannelConnectionStatus = ChannelConnectionStatus;

const ChannelProvider = {
  WHATSAPP_CLOUD: "WHATSAPP_CLOUD",
  GMAIL: "GMAIL",
  MICROSOFT_365: "MICROSOFT_365",
  WEBSITE_FORM: "WEBSITE_FORM",
  INTERNAL: "INTERNAL",
  DEVELOPMENT_SIMULATOR: "DEVELOPMENT_SIMULATOR",
  GUPSHUP: "GUPSHUP",
}
exports.ChannelProvider = ChannelProvider;

const CommunicationConnectionStatus = {
  NOT_CONFIGURED: "NOT_CONFIGURED",
  CONFIGURED: "CONFIGURED",
  VERIFIED: "VERIFIED",
  DISABLED: "DISABLED",
  ERROR: "ERROR",
}
exports.CommunicationConnectionStatus = CommunicationConnectionStatus;

const MailchimpConnectionStatus = {
  CHOOSE_AUDIENCE: "CHOOSE_AUDIENCE",
  ACTIVE: "ACTIVE",
  NEEDS_RECONNECT: "NEEDS_RECONNECT",
}
exports.MailchimpConnectionStatus = MailchimpConnectionStatus;

const MarketingConsentStatus = {
  GIVEN: "GIVEN",
  WITHDRAWN: "WITHDRAWN",
}
exports.MarketingConsentStatus = MarketingConsentStatus;

const MembershipRole = {
  OWNER: "OWNER",
  ADMIN: "ADMIN",
  MANAGER: "MANAGER",
  AGENT: "AGENT",
}
exports.MembershipRole = MembershipRole;

const MetaAdAccountStatus = {
  CONNECTED: "CONNECTED",
  NEEDS_RECONNECT: "NEEDS_RECONNECT",
}
exports.MetaAdAccountStatus = MetaAdAccountStatus;

const MetaLeadConnectionStatus = {
  ACTIVE: "ACTIVE",
  NEEDS_RECONNECT: "NEEDS_RECONNECT",
}
exports.MetaLeadConnectionStatus = MetaLeadConnectionStatus;

const PortalConnectionStatus = {
  NOT_CONFIGURED: "NOT_CONFIGURED",
  PENDING_APPROVAL: "PENDING_APPROVAL",
  CONNECTED: "CONNECTED",
  ERROR: "ERROR",
  DISABLED: "DISABLED",
}
exports.PortalConnectionStatus = PortalConnectionStatus;

const PortalProvider = {
  PROPERTY_FINDER: "PROPERTY_FINDER",
  BAYUT: "BAYUT",
  DUBIZZLE: "DUBIZZLE",
}
exports.PortalProvider = PortalProvider;

const TransactionType = {
  BUY: "BUY",
  RENT: "RENT",
  INVEST: "INVEST",
}
exports.TransactionType = TransactionType;

const WebhookDeliveryStatus = {
  PENDING: "PENDING",
  SENDING: "SENDING",
  DELIVERED: "DELIVERED",
  FAILED: "FAILED",
}
exports.WebhookDeliveryStatus = WebhookDeliveryStatus;

const WebhookEndpointStatus = {
  ACTIVE: "ACTIVE",
  OFF: "OFF",
}
exports.WebhookEndpointStatus = WebhookEndpointStatus;

const connectorConfig = {
  connector: 'integrations',
  serviceId: 'estateos',
  location: 'us-east4'
};
exports.connectorConfig = connectorConfig;

function integrationsOverview(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeQuery('IntegrationsOverview', inputVars, inputOpts);
}
exports.integrationsOverview = integrationsOverview;

function createApiKey(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeMutation('CreateApiKey', inputVars, inputOpts);
}
exports.createApiKey = createApiKey;

function revokeApiKey(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeMutation('RevokeApiKey', inputVars, inputOpts);
}
exports.revokeApiKey = revokeApiKey;

function apiKeyByHash(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeQuery('ApiKeyByHash', inputVars, inputOpts);
}
exports.apiKeyByHash = apiKeyByHash;

function apiKeyCreator(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeQuery('ApiKeyCreator', inputVars, inputOpts);
}
exports.apiKeyCreator = apiKeyCreator;

function touchApiKey(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeMutation('TouchApiKey', inputVars, inputOpts);
}
exports.touchApiKey = touchApiKey;

function contactMarketing(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeQuery('ContactMarketing', inputVars, inputOpts);
}
exports.contactMarketing = contactMarketing;

function setContactMarketingConsent(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeMutation('SetContactMarketingConsent', inputVars, inputOpts);
}
exports.setContactMarketingConsent = setContactMarketingConsent;

function applyFormMarketingConsents(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeMutation('ApplyFormMarketingConsents', inputVars, inputOpts);
}
exports.applyFormMarketingConsents = applyFormMarketingConsents;

function mailchimpOverview(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeQuery('MailchimpOverview', inputVars, inputOpts);
}
exports.mailchimpOverview = mailchimpOverview;

function mailchimpCredentials(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeQuery('MailchimpCredentials', inputVars, inputOpts);
}
exports.mailchimpCredentials = mailchimpCredentials;

function saveMailchimpConnection(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeMutation('SaveMailchimpConnection', inputVars, inputOpts);
}
exports.saveMailchimpConnection = saveMailchimpConnection;

function chooseMailchimpAudience(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeMutation('ChooseMailchimpAudience', inputVars, inputOpts);
}
exports.chooseMailchimpAudience = chooseMailchimpAudience;

function disconnectMailchimp(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeMutation('DisconnectMailchimp', inputVars, inputOpts);
}
exports.disconnectMailchimp = disconnectMailchimp;

function activeMailchimpConnections(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeQuery('ActiveMailchimpConnections', inputVars, inputOpts);
}
exports.activeMailchimpConnections = activeMailchimpConnections;

function claimMailchimpSync(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeMutation('ClaimMailchimpSync', inputVars, inputOpts);
}
exports.claimMailchimpSync = claimMailchimpSync;

function releaseMailchimpSync(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeMutation('ReleaseMailchimpSync', inputVars, inputOpts);
}
exports.releaseMailchimpSync = releaseMailchimpSync;

function dueMailchimpContacts(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeQuery('DueMailchimpContacts', inputVars, inputOpts);
}
exports.dueMailchimpContacts = dueMailchimpContacts;

function saveMailchimpMember(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeMutation('SaveMailchimpMember', inputVars, inputOpts);
}
exports.saveMailchimpMember = saveMailchimpMember;

function agreedMailchimpAddresses(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeQuery('AgreedMailchimpAddresses', inputVars, inputOpts);
}
exports.agreedMailchimpAddresses = agreedMailchimpAddresses;

function withdrawConsentFromMailchimp(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeMutation('WithdrawConsentFromMailchimp', inputVars, inputOpts);
}
exports.withdrawConsentFromMailchimp = withdrawConsentFromMailchimp;

function setMailchimpMemberState(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeMutation('SetMailchimpMemberState', inputVars, inputOpts);
}
exports.setMailchimpMemberState = setMailchimpMemberState;

function saveMailchimpComparison(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeMutation('SaveMailchimpComparison', inputVars, inputOpts);
}
exports.saveMailchimpComparison = saveMailchimpComparison;

function saveMailchimpWebhook(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeMutation('SaveMailchimpWebhook', inputVars, inputOpts);
}
exports.saveMailchimpWebhook = saveMailchimpWebhook;

function stopMailchimpSync(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeMutation('StopMailchimpSync', inputVars, inputOpts);
}
exports.stopMailchimpSync = stopMailchimpSync;

function mailchimpConnectionByWebhook(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeQuery('MailchimpConnectionByWebhook', inputVars, inputOpts);
}
exports.mailchimpConnectionByWebhook = mailchimpConnectionByWebhook;

function apiLeads(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeQuery('ApiLeads', inputVars, inputOpts);
}
exports.apiLeads = apiLeads;

function apiContacts(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeQuery('ApiContacts', inputVars, inputOpts);
}
exports.apiContacts = apiContacts;

function apiListings(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeQuery('ApiListings', inputVars, inputOpts);
}
exports.apiListings = apiListings;

function apiViewings(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeQuery('ApiViewings', inputVars, inputOpts);
}
exports.apiViewings = apiViewings;

function apiDeals(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeQuery('ApiDeals', inputVars, inputOpts);
}
exports.apiDeals = apiDeals;

function apiLeadSource(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeQuery('ApiLeadSource', inputVars, inputOpts);
}
exports.apiLeadSource = apiLeadSource;

function registerApiLeadSource(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeMutation('RegisterApiLeadSource', inputVars, inputOpts);
}
exports.registerApiLeadSource = registerApiLeadSource;

function findApiIdempotencyKey(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeQuery('FindApiIdempotencyKey', inputVars, inputOpts);
}
exports.findApiIdempotencyKey = findApiIdempotencyKey;

function captureApiLead(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeMutation('CaptureApiLead', inputVars, inputOpts);
}
exports.captureApiLead = captureApiLead;

function createWebhookEndpoint(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeMutation('CreateWebhookEndpoint', inputVars, inputOpts);
}
exports.createWebhookEndpoint = createWebhookEndpoint;

function setWebhookEndpointStatus(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeMutation('SetWebhookEndpointStatus', inputVars, inputOpts);
}
exports.setWebhookEndpointStatus = setWebhookEndpointStatus;

function deleteWebhookEndpoint(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeMutation('DeleteWebhookEndpoint', inputVars, inputOpts);
}
exports.deleteWebhookEndpoint = deleteWebhookEndpoint;

function webhookDeliveries(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeQuery('WebhookDeliveries', inputVars, inputOpts);
}
exports.webhookDeliveries = webhookDeliveries;

function resendWebhookDelivery(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeMutation('ResendWebhookDelivery', inputVars, inputOpts);
}
exports.resendWebhookDelivery = resendWebhookDelivery;

function queueWebhookDeliveries(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeMutation('QueueWebhookDeliveries', inputVars, inputOpts);
}
exports.queueWebhookDeliveries = queueWebhookDeliveries;

function dueWebhookDeliveries(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeQuery('DueWebhookDeliveries', inputVars, inputOpts);
}
exports.dueWebhookDeliveries = dueWebhookDeliveries;

function claimWebhookDelivery(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeMutation('ClaimWebhookDelivery', inputVars, inputOpts);
}
exports.claimWebhookDelivery = claimWebhookDelivery;

function webhookDeliveryContext(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeQuery('WebhookDeliveryContext', inputVars, inputOpts);
}
exports.webhookDeliveryContext = webhookDeliveryContext;

function finishWebhookDelivery(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeMutation('FinishWebhookDelivery', inputVars, inputOpts);
}
exports.finishWebhookDelivery = finishWebhookDelivery;

function markWebhookEndpointDelivered(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeMutation('MarkWebhookEndpointDelivered', inputVars, inputOpts);
}
exports.markWebhookEndpointDelivered = markWebhookEndpointDelivered;

function markWebhookEndpointFailing(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeMutation('MarkWebhookEndpointFailing', inputVars, inputOpts);
}
exports.markWebhookEndpointFailing = markWebhookEndpointFailing;

function switchOffWebhookEndpoint(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeMutation('SwitchOffWebhookEndpoint', inputVars, inputOpts);
}
exports.switchOffWebhookEndpoint = switchOffWebhookEndpoint;

function purgeIntegrationHistory(dcOrVarsOrOptions, varsOrOptions, options) {
  const { dc: dcInstance, vars: inputVars, options: inputOpts} = validateAdminArgs(connectorConfig, dcOrVarsOrOptions, varsOrOptions, options, true, true);
  dcInstance.useGen(true);
  return dcInstance.executeMutation('PurgeIntegrationHistory', inputVars, inputOpts);
}
exports.purgeIntegrationHistory = purgeIntegrationHistory;

